import assert from 'node:assert/strict';
import {mkdtemp, rm, readFile, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import server from '../server.mjs';
import tui from '../tui.mjs';
import {collectReplies, makePage, savePreview} from '../lib/preview.mjs';

async function setup(t) {
  const dir=await mkdtemp(path.join(tmpdir(),'oc-math-')); t.after(()=>rm(dir,{force:true,recursive:true}));
  const options={dataDir:dir}, hooks=await server({},options);
  const ids={sessionID:'ses_1',messageID:'msg_1',partID:'prt_1'};
  const text='A $k^2$ 与 `例：$x$`。', out={text};
  const envelope=(role,value=out.text)=>({info:{id:ids.messageID,sessionID:ids.sessionID,role},parts:[{type:'text',sessionID:ids.sessionID,messageID:ids.messageID,id:ids.partID,text:value}]});
  return {dir, options, hooks, ids, text, out, envelope};
}
test('completion stores the original before simplifying, and restores only matching assistant context', async t=>{
  const {dir,hooks,ids,text,out,envelope}=await setup(t);
  await hooks['experimental.text.complete'](ids,out); assert.match(out.text,/k²/);
  const messages=[envelope('assistant'),envelope('user'),envelope('assistant',out.text+'!')];
  await hooks['experimental.chat.messages.transform']({}, {messages});
  assert.deepEqual(messages.map(m=>m.parts[0].text), [text,out.text,out.text+'!']);
  const rows=await collectReplies(dir,ids.sessionID,[envelope('assistant'),envelope('user'),{info:{role:'assistant',sessionID:'ses_other'},parts:[{type:'text',text:'$bad$'}]}]);
  assert.deepEqual(rows.map(r=>r.text),[text]);
});
test('unwritable original store never changes a reply', async t=>{
  const {dir,ids,text,out}=await setup(t); const file=path.join(dir,'not-directory'); await writeFile(file,'x');
  const hooks=await server({},{dataDir:file}); await hooks['experimental.text.complete'](ids,out); assert.equal(out.text,text);
});
test('existing raw messages render offline; prose/HTML and code stay inert, Chinese math is typeset', async t=>{
  const {dir,ids,envelope}=await setup(t);
  const example=await readFile(new URL('../examples/waveguide.md',import.meta.url),'utf8');
  const rows=await collectReplies(dir,ids.sessionID,[envelope('assistant', example+'\n\n`$z$`\n\n<img src="https://example.invalid/t">'),envelope('assistant','no formula')]);
  assert.equal(rows.length,1);
  const page=await makePage(rows); assert.match(page,/<math\b/); assert.match(page,/侧表面牵引虚功/); assert.match(page,/<mtable/); assert.match(page,/<mfrac/);
  assert.match(page,/<code>\$z\$<\/code>/); assert.doesNotMatch(page,/<img\b|<script\b|url\(["']?(?:https?:|fonts\/)/i); assert.match(page,/data:font\/woff2;base64,/);
  const file=await savePreview(dir,ids.sessionID,rows); assert.equal(await readFile(file,'utf8'),page);
});
test('/math is registered in the palette and handles an empty session without opening anything',async t=>{
  const {dir}=await setup(t); let layer; const notifications=[];
  const api={keymap:{registerLayer(l){layer=l;return ()=>{};}},lifecycle:{onDispose(){}},route:{current:{name:'session',params:{sessionID:'ses_empty'}}},ui:{dialog:{clear(){}},toast(m){notifications.push(m.message);}},state:{path:{directory:dir},session:{messages:()=>[]},part:()=>[]},client:{session:{messages:async()=>({data:[]})}}};
  await tui.tui(api,{dataDir:dir}); assert.equal(layer.commands[0].slashName,'math'); await layer.commands[0].run(); assert.match(notifications.join(' '),/没有|未找到/);
});
test('math preview keeps part, quote, list and GFM table boundaries',async t=>{
  const {dir,ids,envelope}=await setup(t),m=envelope('assistant','```text\nplain text before a tool');
  m.parts.push({type:'tool'}, {type:'text',id:'p2',text:'> $$\n> x^2\n> $$\n\n- 量：\n  $$a=b$$\n\n|量|值|\n|---|---|\n|k|$k^2$|'});
  const rows=await collectReplies(dir,ids.sessionID,[m]); assert.equal(rows.length,1);
  const page=await makePage(rows); assert.match(page,/<blockquote>(?:(?!<\/blockquote>)[\s\S])*?<math\b/);
  assert.match(page,/<li>(?:(?!<\/li>)[\s\S])*?<math\b/);
  assert.match(page,/<td><span class="inline">[\s\S]*?<math\b/);
});
