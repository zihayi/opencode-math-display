// Optional Windows ConPTY test. Use the isolated fixture printed by
// smoke-host.mjs --keep; MATH_TEST_PTY may point at a separate node-pty install.
const pty=require(process.env.MATH_TEST_PTY || '@lydell/node-pty');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const [root,sid]=process.argv.slice(2);
if(!root || !/^ses_\w+$/.test(sid||'') || !path.basename(root).startsWith('oc-math-host-')) throw Error('Provide the synthetic host fixture root and session id');
const cli=process.env.MATH_TEST_CLI || path.join(process.env.APPDATA,'npm','node_modules','opencode-ai','bin','opencode.exe');
const env={...process.env}; for(const k of Object.keys(env)) if(k.startsWith('OPENCODE_')) delete env[k];
Object.assign(env,{XDG_CONFIG_HOME:path.join(root,'config'),XDG_DATA_HOME:path.join(root,'data'),XDG_STATE_HOME:path.join(root,'state'),XDG_CACHE_HOME:path.join(root,'cache'),OPENCODE_CONFIG_DIR:path.join(root,'config','opencode'),OPENCODE_DISABLE_AUTOUPDATE:'1',OPENCODE_DISABLE_DEFAULT_PLUGINS:'1',OPENCODE_DISABLE_MODELS_FETCH:'1',OPENCODE_DISABLE_EXTERNAL_SKILLS:'1',TERM:'xterm-256color'});
const file=path.join(root,'math','previews',crypto.createHash('sha256').update(sid).digest('hex')+'.html');
const before=fs.statSync(file,{throwIfNoEntry:false})?.mtimeMs || 0;
const term=pty.spawn(cli,['--session',sid],{name:'xterm-256color',cols:140,rows:42,cwd:path.join(root,'project'),env});
let screen='',sent=false,done=false; const start=Date.now();
term.onData(data=>{screen=(screen+data).slice(-160000); if(data.includes('\x1b[6n')) term.write('\x1b[1;1R');});
function finish(ok,reason){if(done)return;done=true;clearInterval(timer);console.log(reason);if(!ok){fs.writeFileSync(path.join(root,'tui-capture.txt'),screen);process.exitCode=1;}try{term.kill();}catch{}}
const timer=setInterval(()=>{
  if(!sent && (screen.includes('K₁') || screen.includes('内部应力虚功') || Date.now()-start>18000)){
    sent=true;term.write('/math');setTimeout(()=>{if(!done)term.write('\r');},700);
  }
  if((fs.statSync(file,{throwIfNoEntry:false})?.mtimeMs||0)>before && fs.readFileSync(file,'utf8').includes('侧表面牵引虚功')) finish(true,'Real TUI /math generated the typeset fixture: '+file);
  else if(Date.now()-start>50000) finish(false,'No preview; diagnostic capture in '+root);
},230);
term.onExit(()=>{if(!done)finish(false,'TUI exited before preview');});
