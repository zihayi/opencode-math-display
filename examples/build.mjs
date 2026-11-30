import {readFile,writeFile} from 'node:fs/promises';
import {makePage} from '../lib/preview.mjs';
import {terminalText} from '../lib/math.mjs';
const source=await readFile(new URL('./waveguide.md',import.meta.url),'utf8');
await writeFile(new URL('./waveguide.html',import.meta.url),await makePage([{text:source}]),'utf8');
console.log(terminalText(source));
