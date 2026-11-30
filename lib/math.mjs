import { fromMarkdown } from 'mdast-util-from-markdown';
import katex from 'katex';
import { linearMathML } from './linear.mjs';

export const maxFormula = 16384;
export function typeset(tex, displayMode, output) {
  if (tex.length > maxFormula) throw new Error('Formula too long');
  let refused=false;
  const markup=katex.renderToString(tex, { displayMode, output, throwOnError: true,
    strict: 'ignore', trust: () => {refused=true;return false;}, maxExpand: 600, maxSize: 32 });
  if (refused) throw new Error('Unsupported TeX command');
  return markup;
}

// CommonMark supplies precise source offsets, including variable-length backtick
// spans, tilde fences, CRLF, nested lists and indented code. Never reserialize it.
const protectedNodes = new Set(['code', 'inlineCode', 'html', 'definition', 'image', 'imageReference', 'link', 'linkReference']);
function protectedRanges(tree) {
  const ranges = [], stack = [tree];
  while (stack.length) {
    const node = stack.pop();
    if (protectedNodes.has(node.type)) ranges.push([node.position.start.offset, node.position.end.offset]);
    else if (node.children) for (let i = node.children.length - 1; i >= 0; --i) stack.push(node.children[i]);
  }
  return ranges;
}

// A failed single-dollar close is not skipped in search of a later close:
// doing that would join a currency amount to an unrelated real formula.
function closing(s, start, end, close) {
  const single = close === '$';
  const limit = Math.min(end, start + maxFormula + close.length);
  for (let i = start; i < limit; ++i) {
    if (single && (s[i] === '\n' || s[i] === '\r')) return -1;
    if (s.startsWith(close, i) && i + close.length <= end) {
      if (single && (s[i + 1] === '$' || /\s/.test(s[i - 1]) || /[0-9]/.test(s[i + 1] || ''))) return -1;
      return i;
    }
    if (s[i] === '\\') ++i;
  }
  return -1;
}

export function segments(text) {
  if (!text || (!text.includes('$') && !/\\[([]/.test(text))) return [{ kind: 'text', raw: text }];
  const found = []; let last = 0;
  const amountBeforeProse=/\d+(?:,\d{3})*(?:\.\d+)?(?=[，。；：！？、\p{Script=Han}]|[,;:]\s)/uy;
  function scan(lo, hi) {
    for (let i = lo; i < hi;) {
      let open, close, kind;
      if (text.startsWith('$$', i)) { open = close = '$$'; kind = 'block'; }
      else if (text[i] === '$' && !/\s/.test(text[i+1] || ' ')) { open = close = '$'; kind = 'inline'; }
      else if (text.startsWith('\\[', i)) { open = '\\['; close = '\\]'; kind = 'block'; }
      else if (text.startsWith('\\(', i)) { open = '\\('; close = '\\)'; kind = 'inline'; }
      else { i += text[i] === '\\' ? 2 : 1; continue; }
      const start = i + open.length;
      amountBeforeProse.lastIndex=start;
      if (open === '$' && amountBeforeProse.test(text)) { i=start; continue; }
      const j = closing(text, start, hi, close);
      if (j < 0 && kind === 'block') return; // Do not reinterpret fragments inside unfinished display math.
      if (j < 0 || !text.slice(start, j).trim()) { i = start; continue; }
      if (i > last) found.push({ kind: 'text', raw: text.slice(last, i) });
      last = j + close.length;
      let tex=text.slice(start,j);
      if (tex.includes('\n')) {
        const prefix=text.slice(text.lastIndexOf('\n',i-1)+1,i);
        const depth=prefix.match(/^(?: {0,3}>[ \t]?)+/)?.[0].split('>').length-1;
        if (depth>0) tex=tex.replace(new RegExp(`(\\r?\\n)(?: {0,3}>[ \\t]?){1,${depth}}`,'g'),'$1');
      }
      found.push({ kind, tex, raw: text.slice(i, last) });
      i = last;
    }
  }
  let cursor = 0;
  for (const [a,b] of protectedRanges(fromMarkdown(text))) { scan(cursor,a); cursor=b; }
  scan(cursor,text.length);
  if (last < text.length) found.push({ kind: 'text', raw: text.slice(last) });
  return found;
}

function codeSpan(s) {
  const runs = s.match(/`+/g) || [];
  const fence = '`'.repeat(runs.reduce((n, r) => Math.max(n, r.length + 1), 1));
  return fence + (runs.length ? ` ${s} ` : s) + fence;
}

export function terminalText(text) {
  let result='',previousMath=false;
  for (const part of segments(text)) {
    let next=part.raw, math=false;
    if (part.kind !== 'text') {
    try {
      const s = linearMathML(typeset(part.tex, part.kind === 'block', 'mathml'));
      if (s) { next=codeSpan(s); math=true; }
    } catch { /* Keep the exact delimiter and source. */ }
    }
    if ((math || previousMath) && result.endsWith('`') && next.startsWith('`')) result+=' ';
    result+=next; previousMath=math;
  }
  return result;
}
