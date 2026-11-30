import {spawn} from 'node:child_process';
import {dataDir} from './lib/store.mjs';
import {collectReplies,savePreview} from './lib/preview.mjs';

function openFile(file) {
  const program=process.platform==='win32'?'explorer.exe':(process.platform==='darwin'?'open':'xdg-open');
  return new Promise((resolve,reject)=>{
    const child=spawn(program,[file],{shell:false,detached:true,stdio:'ignore',windowsHide:true});
    child.once('error',reject); child.once('spawn',()=>{child.unref();resolve();});
  });
}

export default {
  id:'opencode-math-display',
  async tui(api,options) {
    const dir=dataDir(options); let busy=false;
    const toast=(message,variant='info')=>api.ui.toast({title:'公式预览',message,variant});
    const remove=api.keymap.registerLayer({commands:[{
      namespace:'palette',name:'math-display.preview',title:'查看公式 · 离线论文版',desc:'查看当前会话中含公式的回复',category:'Math',slashName:'math',
      async run() {
        api.ui.dialog.clear();
        const route=api.route.current, sessionID=route.name==='session' && route.params?.sessionID;
        if (!sessionID) { toast('请先打开一个会话。'); return; }
        if (busy) return;
        busy=true;
        try {
          let messages;
          try { const result=await api.client.session.messages({sessionID,directory:api.state.path.directory}); messages=result.data; } catch {}
          if (!Array.isArray(messages)) messages=api.state.session.messages(sessionID).map(info=>({info,parts:api.state.part(info.id)}));
          const rows=await collectReplies(dir,sessionID,messages);
          if (!rows.length) { toast('当前会话没有找到含 LaTeX 公式的回复。'); return; }
          const file=await savePreview(dir,sessionID,rows);
          try { await openFile(file); toast(`已生成 ${rows.length} 条公式回复的离线预览。`,'success'); }
          catch { toast(`请手动打开：${file}`,'warning'); }
        } catch { toast('生成预览失败，请检查插件依赖与数据目录是否可写。','error'); }
        finally { busy=false; }
      },
    }],bindings:[]});
    api.lifecycle.onDispose(remove);
  },
};
