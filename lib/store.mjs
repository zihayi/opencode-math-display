import {createHash, randomUUID} from 'node:crypto';
import {mkdir, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import path from 'node:path';

export const digest = s => createHash('sha256').update(s).digest('hex');
export function dataDir(options = {}) {
  return path.resolve(options.dataDir || process.env.OPENCODE_MATH_HOME ||
    path.join(process.env.XDG_DATA_HOME || path.join(homedir(),'.local','share'),'opencode','math-display'));
}
export async function atomicWrite(file, text) {
  await mkdir(path.dirname(file), {recursive:true, mode:0o700});
  const tmp = file + '.' + randomUUID() + '.tmp';
  try { await writeFile(tmp,text,{flag:'wx',mode:0o600}); await rename(tmp,file); }
  finally { await rm(tmp,{force:true}).catch(()=>{}); }
}
function recordFile(dir, sessionID, messageID, partID) {
  if (![sessionID,messageID,partID].every(x=>typeof x === 'string' && x.length)) return;
  return path.join(dir,'originals',digest(sessionID),digest(JSON.stringify([messageID,partID]))+'.json');
}
export async function remember(dir, ids, raw, shown) {
  const file=recordFile(dir,ids.sessionID,ids.messageID,ids.partID);
  if (!file) throw new Error('Missing part identity');
  await atomicWrite(file,JSON.stringify({v:1,shown:digest(shown),raw}));
}
export async function original(dir, sessionID, messageID, part) {
  if (!part.text?.includes('`')) return part.text;
  const file = recordFile(dir,sessionID,messageID,part.id);
  if (file) try {
    const entry=JSON.parse(await readFile(file,'utf8'));
    if (entry.v === 1 && typeof entry.raw === 'string' && entry.shown === digest(part.text)) return entry.raw;
  } catch { /* Original, edited, imported or not transformed on this machine. */ }
  return part.text;
}
