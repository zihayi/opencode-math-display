import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {segments, terminalText} from '../lib/math.mjs';

const example = await readFile(new URL('../examples/waveguide.md', import.meta.url), 'utf8');
test('the real waveguide reply stays legible, with inertia, boundary labels, accents and subscripts', () => {
  const result = terminalText(example);
  for (const s of ['∫', 'δ', '∂', '惯性项', '内部应力虚功', '侧表面牵引虚功', 'ᵀ', 'u\u0308', 'K₁', 'k²', 'ω²']) assert.ok(result.includes(s), s);
  assert.doesNotMatch(result, /\\underbrace|\\mathbf|\\frac|\\begin/);
  assert.equal(terminalText(result), result);
});
test('the determinant equation has readable function boundaries and no invisible spacing marks', () => {
  const tex = String.raw`\[\det D(k,\omega) = \det\!\left(K_1 + ikK_2 + k^2K_3 - \omega^2M\right) = 0.\]`;
  assert.equal(terminalText(tex), '`det D(k,ω) = det(K₁ + ikK₂ + k²K₃ − ω²M) = 0.`');
});
test('function arguments, scripted names and explicit TeX spaces stay distinct', () => {
  assert.equal(terminalText(String.raw`$\sin^2 x + \operatorname{rank}(A) + a\!b + a\,b$`), '`sin² x + rank(A) + ab + a b`');
});
test('all four delimiters preserve exact source slices and ordering', () => {
  const t = String.raw`行内 $x$ 与 \(y\)；块 $$a+b$$ 和 \[c+d\]。`;
  assert.deepEqual(segments(t).filter(x=>x.kind!=='text').map(x=>x.kind), ['inline','inline','block','block']);
  assert.equal(segments(t).map(x=>x.raw).join(''),t);
});
test('code, prices, escaped delimiters, links and incomplete formulae survive byte for byte', () => {
  const t = ['价格 $5–$12 和 $8.50，字面 \\$x\\$；`$a$`、``x `$b$` ``。', '', '~~~js', 'const t = "$q$"', '~~~', '', '    $v$', '', '[example](https://example.org/$w$)', '', '未闭合 \\[abc'].join('\r\n');
  assert.equal(terminalText(t), t);
});
test('invalid TeX falls back and does not prevent the next formula', () => {
  const out=terminalText(String.raw`A $\notAnOpenCodeMacro{z}$，B $k^2$。`);
  assert.ok(out.includes(String.raw`$\notAnOpenCodeMacro{z}$`)); assert.ok(out.includes('k²'));
});
test('fractions, grouped powers and square roots preserve mathematical scope', () => {
  const out=terminalText(String.raw`$\frac{x+1}{y-1}$，` + '${a+b}^2$' + String.raw` 与 $\sqrt{x+y}$`);
  assert.match(out,/\(x\s*\+\s*1\)\/\(y\s*−\s*1\)/); assert.match(out,/\(a\s*\+\s*b\)²/); assert.match(out,/√\(x\s*\+\s*y\)/);
});
test('fraction divisors, power towers, and labelled sums cannot silently change value',()=>{
  assert.match(terminalText(String.raw`$8/\frac{4}{2}$`),/8\/\(\(4\)\/\(2\)\)/);
  assert.match(terminalText('${x^2}^3$'),/\(x²\)³/);
  assert.match(terminalText(String.raw`$c\underbrace{a+b}_{\text{总量}}$`),/c\(a\s*\+\s*b\)〔总量〕/);
});
test('unsupported math variants, decorated relations and refused commands stay intact',()=>{
  for(const t of [String.raw`$\mathbb{R}\ne R$`,String.raw`$a\overset{\text{定义}}{=}b$`,String.raw`$\href{docs}{E=mc^2}$`]) assert.equal(terminalText(t),t);
});
test('Chinese prices, truncated displays, blockquote markers and adjacent code',()=>{
  assert.equal(terminalText('价格$5，令$x^2$。'),'价格$5，令`x²`。');
  const truncated=String.raw`$$\text{若 $x^2$ 则成立}`; assert.equal(terminalText(truncated),truncated);
  assert.equal(terminalText('> $$\n> a=b\n> $$'),'> `a = b`');
  assert.equal(terminalText('`cmd`$x$`path`'),'`cmd` `x` `path`');
});
