import { SaxesParser } from 'saxes';

const zipped = (plain, fancy) => new Map([...plain].map((c,i) => [c,[...fancy][i]]));
const sup = zipped('0123456789+-−=()inT', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁼⁽⁾ⁱⁿᵀ');
const sub = zipped('0123456789+-−=()aehijklmnoprstuvx', '₀₁₂₃₄₅₆₇₈₉₊₋₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ');
const accents = new Map(Object.entries({'¨':'\u0308','˙':'\u0307','·':'\u0307','^':'\u0302','ˆ':'\u0302','~':'\u0303','˜':'\u0303','¯':'\u0304','‾':'\u0305','→':'\u20d7','ˇ':'\u030c','´':'\u0301'}));
const spaced = /^[+=−±∓×÷·⋅≠≈≡≤≥<>→⇒⇔∈∉∝∼∧∨]$/u;
const applyFunction = '\u2061';
function script(value, mapping, mark) {
  const raw = value.trim();
  if ([...raw].every(c => mapping.has(c))) return [...raw].map(c=>mapping.get(c)).join('');
  return `${mark}(${raw})`;
}
function present(n) {
  if (n.attributes.mathvariant && !['normal','bold','italic','bold-italic','sans-serif'].includes(n.attributes.mathvariant)) throw new Error('Distinct math alphabet');
  const kids = n.children, p = i => present(kids[i]).trim();
  const all = () => kids.map(present).join('');
  // Group multiple factors on the base as well: {ab}^2 and ab^2 differ.
  const base = (suffix = '') => {
    const b = kids[0], value = p(0);
    // KaTeX puts ApplyFunction inside a scripted name's base. The argument
    // follows the whole name (sin² x), not the letters before the script.
    if (b.name === 'mrow' && b.children.length === 2 && b.children[0].name === 'mi' && b.children[1].text === applyFunction) {
      return value.slice(0,-1) + suffix + applyFunction;
    }
    const group = (b.name === 'mrow' && b.children.length > 1) || ['mfrac','msub','msup','msubsup','munder','mover','munderover'].includes(b.name);
    return (group ? `(${value})` : value) + suffix;
  };
  switch (n.name) {
    case 'mi': case 'mn': return n.text;
    // KaTeX encodes negative spaces (e.g. \!) as a space plus U+2063.
    case 'mtext': return n.text.replace(/[\u2005\u2009\u200a\u205f]\u2063/gu,'');
    case 'mo':
      if (kids.length) throw new Error('Decorated operator');
      return spaced.test(n.text) ? ` ${n.text} ` : n.text;
    case 'span': case 'math': case 'mrow': case 'mstyle': case 'mtd': return all();
    case 'semantics': return p(0); // Other child is the source annotation, not another operand.
    case 'mspace': return parseFloat(n.attributes.width) <= 0 ? '' : ' ';
    case 'msub': return base(script(p(1), sub, '_'));
    case 'msup': return base(script(p(1), sup, '^'));
    case 'msubsup': return base(script(p(1), sub, '_') + script(p(2), sup, '^'));
    case 'mfrac': {
      if (/^0(?:$|[^\d.])/.test(n.attributes.linethickness || '')) throw new Error('Stack without fraction bar');
      const r=`(${p(0)})/(${p(1)})`;
      return n.asFactor ? `(${r})` : r;
    }
    case 'msqrt': return `√(${all().trim()})`;
    case 'mroot': return `root[${p(1)}](${p(0)})`;
    case 'mover': case 'munder': {
      const mark = p(1), over = n.name === 'mover';
      if (mark === '⏟' || mark === '⏞') return base();
      if (['mover','munder'].includes(kids[0].name) && ['⏞','⏟'].includes(kids[0].children[1]?.text)) return `${p(0)}〔${mark}〕`;
      if (over && accents.has(mark)) return [...p(0)].length === 1 ? p(0) + accents.get(mark) : `(${p(0)})` + accents.get(mark);
      if (over && n.attributes.accent === 'true') throw new Error('Unsupported accent');
      return base(script(mark, over ? sup : sub, over ? '^' : '_'));
    }
    case 'munderover': return base(script(p(1),sub,'_') + script(p(2),sup,'^'));
    case 'mtable': return kids.map(present).join('; ');
    case 'mtr': return kids.map(k=>present(k).trim()).join(', ');
    default: throw new Error(`Unsupported MathML: ${n.name}`);
  }
}

export function linearMathML(xml) {
  let root; const stack = [], parser = new SaxesParser();
  parser.on('opentag', ({name,attributes}) => {
    if (stack.length > 140) throw new Error('Deep formula');
    const node = {name, attributes, children:[], text:''};
    if (stack.length) stack.at(-1).children.push(node); else root=node;
    stack.push(node);
  });
  parser.on('text', s=> { if (stack.length) stack.at(-1).text += s; });
  parser.on('closetag', ()=>stack.pop());
  parser.write(xml.replaceAll('&nbsp;','&#160;')).close();
  // A fraction stands on its own in 2-D, but a slash is not an atom in
  // linear notation. Group it whenever a surrounding row has other tokens.
  function markFactors(n,asFactor=false) {
    n.asFactor=asFactor;
    for (const c of n.children) markFactors(c, (n.name==='mrow' && n.children.length>1) || (['mrow','mstyle'].includes(n.name) && asFactor));
  }
  markFactors(root);
  // Resolve application after flattening so det D and det(A) also work
  // across nested rows and negative spaces.
  return present(root).replace(/\u2061(?=\p{P})/gu,'').replaceAll(applyFunction,' ').replace(/\s+/gu,' ').trim();
}
