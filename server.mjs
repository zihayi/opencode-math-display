import {terminalText} from './lib/math.mjs';
import {dataDir, original, remember} from './lib/store.mjs';

export default async function mathDisplay({client},options) {
  const dir=dataDir(options);
  return {
    'experimental.text.complete': async (ids,out) => {
      try {
        const raw=out.text, display=terminalText(raw);
        if (raw === display) return;
        await remember(dir,ids,raw,display); // Never replace text if we lost its source.
        out.text=display;
      } catch {
        try { await client?.app.log({body:{service:'math-display',level:'warn',message:'Could not format or save original; kept reply unchanged.'}}); } catch {}
      }
    },
    'experimental.chat.messages.transform': async (_,out) => {
      for (const {info,parts} of out.messages) {
        if (info.role !== 'assistant') continue;
        for (const p of parts) if (p.type === 'text' && !p.synthetic && !p.ignored) {
          p.text=await original(dir,info.sessionID,info.id,p);
        }
      }
    },
  };
}
