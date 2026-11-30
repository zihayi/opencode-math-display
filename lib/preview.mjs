import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fromMarkdown} from 'mdast-util-from-markdown';
import {gfmTableFromMarkdown} from 'mdast-util-gfm-table';
import {gfmTable} from 'micromark-extension-gfm-table';
import {segments, typeset} from './math.mjs';
import {atomicWrite, digest, original} from './store.mjs';

const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function collectReplies(dir,sessionID,messages) {
  const rows=[];
  for (const {info,parts} of messages) {
    if (info?.role !== 'assistant' || info.sessionID !== sessionID || !Array.isArray(parts)) continue;
    const body=[];
    for (const part of parts) if (part.type === 'text' && typeof part.text === 'string' && !part.ignored && !part.synthetic) {
      body.push(await original(dir, info.sessionID, info.id, part));
    }
    const text=body.join('\n\n');
    if (body.some(s=>segments(s).some(x=>x.kind !== 'text'))) rows.push({text,parts:body,created:info.time?.created});
  }
  return rows.reverse(); // OpenCode returns chronological message order.
}

const dist=path.dirname(createRequire(import.meta.url).resolve('katex'));
let cachedCSS;
async function offlineCSS() {
  if (cachedCSS) return cachedCSS;
  const css=await readFile(path.join(dist,'katex.min.css'),'utf8');
  const sources=[...css.matchAll(/src:\s*url\(["']?(?:\.\/)?fonts\/([\w-]+\.woff2)["']?\)[^;}]+/g)];
  if (!sources.length) throw new Error('Cannot locate bundled KaTeX fonts');
  const fonts=await Promise.all(sources.map(async m=>[m[0],`src:url(data:font/woff2;base64,${(await readFile(path.join(dist,'fonts',m[1]))).toString('base64')}) format("woff2")`]));
  let bundled=css;
  for(const [from,to] of fonts) bundled=bundled.replace(from,to);
  cachedCSS=bundled; return bundled;
}

// Render CommonMark through a small allow-list. Only the local KaTeX renderer
// supplies markup; message HTML, links and images cannot load remote content.
function renderReply(text) {
  let prefix='OCMATHPLACEHOLDER'; while(text.includes(prefix)) prefix+='X';
  const formulae=[];
  const marked=segments(text).map(p=>{
    if(p.kind === 'text') return p.raw;
    const block=p.kind === 'block'; let body;
    try { body=typeset(p.tex,block,'htmlAndMathml'); }
    catch { body=`<code class="unparsed">${esc(p.raw)}</code>`; }
    const token=prefix+formulae.length+'END'; formulae.push(`<span class="${block?'display':'inline'}">${body}</span>`);
    return token;
  }).join('');
  const tokenRE=new RegExp(prefix+'(\\d+)END','g');
  function render(n) {
    const children=()=>n.children?.map(render).join('') || '';
    switch(n.type) {
      case 'root': return children();
      case 'text': return esc(n.value).replace(tokenRE,(whole,i)=>formulae[Number(i)] ?? whole);
      case 'paragraph': return `<p>${children()}</p>`;
      case 'heading': return `<h${n.depth}>${children()}</h${n.depth}>`;
      case 'emphasis': return `<em>${children()}</em>`;
      case 'strong': return `<strong>${children()}</strong>`;
      case 'blockquote': return `<blockquote>${children()}</blockquote>`;
      case 'list': return n.ordered ? `<ol start="${Number(n.start)||1}">${children()}</ol>` : `<ul>${children()}</ul>`;
      case 'listItem': return `<li>${children()}</li>`;
      case 'table': {
        const row=(r,tag)=>'<tr>'+r.children.map(cell=>`<${tag}>${cell.children.map(render).join('')}</${tag}>`).join('')+'</tr>';
        return '<table><thead>'+row(n.children[0],'th')+'</thead><tbody>'+n.children.slice(1).map(r=>row(r,'td')).join('')+'</tbody></table>';
      }
      case 'inlineCode': return `<code>${esc(n.value)}</code>`;
      case 'code': return `<pre><code>${esc(n.value)}</code></pre>`;
      case 'html': return esc(n.value);
      case 'break': return '<br>';
      case 'thematicBreak': return '<hr>';
      case 'image': case 'imageReference': return esc(n.alt || '');
      default: return children();
    }
  }
  return render(fromMarkdown(marked,{extensions:[gfmTable()],mdastExtensions:[gfmTableFromMarkdown()]}));
}

export async function makePage(rows) {
  const css=await offlineCSS();
  const articles=rows.map(({text,parts,created},i)=>`<article><header>${i===0?'最近的公式回复':`更早的公式回复 · ${i+1}`}${created?'　'+esc(new Date(created).toLocaleString('zh-CN')):''}</header>${(parts||[text]).map(renderReply).join('\n')}<details><summary>查看原始 Markdown / LaTeX</summary><pre>${esc(text)}</pre></details></article>`).join('');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OpenCode · 公式预览</title><style>${css}
:root{color-scheme:light dark;font:16px/1.65 system-ui,'Microsoft YaHei',sans-serif}body{margin:0 auto;max-width:64rem;padding:1rem 1.4rem 3rem}article{padding:1.3rem 0;border-top:1px solid #8887}header,summary{font-size:.88rem;color:#688396}h1,h2,h3{line-height:1.3}.display{display:block;overflow-x:auto;padding:.35em 0}.katex-display{margin:.4em 0}.inline .katex{font-size:1.06em}pre{white-space:pre-wrap;overflow-wrap:anywhere}code{font-size:.92em}.unparsed{color:#a75a23}details{margin:1.2rem 0}summary{cursor:pointer}@media print{details{display:none}.display{overflow:visible}}</style></head><body><h1>OpenCode · 公式预览</h1><p>${rows.length} 条含公式的回复，最新在前。</p>${articles}</body></html>`;
}
export async function savePreview(dir,sessionID,rows) {
  const file=path.join(dir,'previews',digest(sessionID)+'.html');
  await atomicWrite(file,await makePage(rows)); return file;
}
