// Optional real-host verification: no cloud model, no user sessions or config.
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
const exec=promisify(execFile);
const root=await mkdtemp(path.join(process.env.MATH_TEST_TMP || tmpdir(),'oc-math-host-'));
const config=path.join(root,'config','opencode'),project=path.join(root,'project'),store=path.join(root,'math');
await mkdir(config,{recursive:true});await mkdir(project);
const cli=process.env.MATH_TEST_CLI || (process.platform==='win32'?path.join(process.env.APPDATA,'npm','node_modules','opencode-ai','bin','opencode.exe'):'opencode');
const raw=await readFile(new URL('../examples/waveguide.md',import.meta.url),'utf8');
const requests=[];
const api=createServer(async(req,res)=>{
  const chunks=[];for await(const c of req) chunks.push(c);
  if(req.method!=='POST'){res.writeHead(404);res.end();return;}
  const body=JSON.parse(Buffer.concat(chunks)); requests.push(body);
  const prefix={id:'math-fixture',created:1,model:'fixture'};
  if(body.stream){
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache'});
    for(const [delta,finish_reason] of [[{role:'assistant',content:raw},null],[{},'stop']]) res.write('data: '+JSON.stringify({...prefix,object:'chat.completion.chunk',choices:[{index:0,delta,finish_reason}]})+'\n\n');
    res.end('data: [DONE]\n\n');
  }else{
    res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({...prefix,object:'chat.completion',choices:[{index:0,message:{role:'assistant',content:'Math fixture'},finish_reason:'stop'}]}));
  }
});
await new Promise(r=>api.listen(0,'127.0.0.1',r));
const env={...process.env}; for(const k of Object.keys(env)) if(k.startsWith('OPENCODE_')) delete env[k];
Object.assign(env,{XDG_CONFIG_HOME:path.join(root,'config'),XDG_DATA_HOME:path.join(root,'data'),XDG_STATE_HOME:path.join(root,'state'),XDG_CACHE_HOME:path.join(root,'cache'),OPENCODE_CONFIG_DIR:config,OPENCODE_DISABLE_AUTOUPDATE:'1',OPENCODE_DISABLE_DEFAULT_PLUGINS:'1',OPENCODE_DISABLE_EXTERNAL_SKILLS:'1',OPENCODE_DISABLE_MODELS_FETCH:'1',NO_COLOR:'1'});
const plugin=(file)=>[new URL('../'+file,import.meta.url).href,{dataDir:store}];
await writeFile(path.join(config,'opencode.json'),JSON.stringify({$schema:'https://opencode.ai/config.json',plugin:[plugin('server.mjs')],enabled_providers:['math-local'],model:'math-local/fixture',small_model:'math-local/fixture',provider:{'math-local':{npm:'@ai-sdk/openai-compatible',name:'Math fixture',options:{baseURL:`http://127.0.0.1:${api.address().port}/v1`,apiKey:'local-fixture'},models:{fixture:{name:'Math fixture'}}}}}));
await writeFile(path.join(config,'tui.json'),JSON.stringify({$schema:'https://opencode.ai/tui.json',plugin:[plugin('tui.mjs')]}));
const run=args=>{
  const result=exec(cli,args,{env,cwd:project,timeout:75000,maxBuffer:16*1024*1024,windowsHide:true});
  result.child.stdin?.end(); // opencode run consumes redirected stdin through EOF.
  return result;
};
try{
  const first=await run(['run','--format','json','-m','math-local/fixture','Show the formula.']);
  const events=first.stdout.split('\n').flatMap(s=>{try{return [JSON.parse(s)];}catch{return [];}});
  const text=events.find(e=>e.type==='text');
  if(!text) throw Error('No assistant text: '+JSON.stringify(events.map(e=>e.error||e.type)).slice(0,1500)+' '+first.stderr.slice(-1500));
  const sid=text.sessionID;
  const exported=JSON.parse((await run(['export',sid])).stdout);
  const answer=exported.messages.find(m=>m.info.role==='assistant').parts.find(p=>p.type==='text').text;
  assert.ok(answer.includes('k²K₃')&&!answer.includes('\\underbrace'), 'Stored final answer should be linearized');
  await run(['run','--format','json','-m','math-local/fixture','--session',sid,'Continue.']);
  assert.ok(requests.some(b=>b.messages?.some(m=>m.role==='assistant'&&JSON.stringify(m.content).includes('underbrace'))),'Next actual model request should contain original LaTeX');
  console.log('Real OpenCode: persisted k²K₃; next local inference received original underbrace.');
  if(process.argv.includes('--keep')) console.log('TUI fixture:',JSON.stringify({root,sid,cli}));
}finally{api.closeAllConnections();await new Promise(r=>api.close(r));if(!process.argv.includes('--keep'))await rm(root,{recursive:true,force:true,maxRetries:4,retryDelay:200});}
