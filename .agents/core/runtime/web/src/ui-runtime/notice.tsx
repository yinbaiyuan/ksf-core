import {createPortal} from 'react-dom';
import {RefreshCw} from 'lucide-react';
import {useState,useSyncExternalStore} from 'react';
import {frontendClient} from './client';
import {documentRecovery,documentReload} from './document';
import './notice.css';
export function FrontendRuntimeNotice({updateHost}:{updateHost:HTMLElement|null}){
  const value=useSyncExternalStore(frontendClient.subscribe,frontendClient.getSnapshot,frontendClient.getSnapshot);
  const recovery=useSyncExternalStore(documentRecovery.subscribe,documentRecovery.getSnapshot,documentRecovery.getSnapshot);
  const reload=useSyncExternalStore(documentReload.subscribe,documentReload.getSnapshot,documentReload.getSnapshot);
  const [opened,setOpened]=useState<string|null>(null);
  const update=value.phase==='ready'&&value.reloadRequired?value.activeReleaseId:null;
  const exportURL=documentRecovery.exportURL(),busy=['preparing','committing','reloading'].includes(reload.phase);
  if(recovery.phase==='failed')return <div className="ksf-frontend-notice" data-ksf-reload-controls="" role="alert"><strong>窗口恢复需要核对</strong><span>{recovery.error}</span><div className="ksf-frontend-notice-actions"><button onClick={()=>void documentRecovery.initialize()}>重新核对</button>{exportURL&&<a href={exportURL} download>导出原恢复记录</a>}<button onClick={()=>documentRecovery.continueWithoutRestoring()}>暂不恢复</button></div></div>;
  if(!busy&&reload.phase!=='failed'&&value.phase!=='expired'&&value.phase!=='disconnected'&&!value.reloadRequired)return null;
  // A healthy older snapshot remains usable. Lease renewals must not take
  // over the workspace. Actual expiry and recovery failures always surface.
  if(update&&updateHost&&opened!==update&&reload.phase==='idle'){
    return createPortal(<button className="ksf-update-reminder" title="工作台有更新，查看并安全重载" aria-label="查看工作台更新" onClick={()=>setOpened(update)}>
      <RefreshCw size={14} aria-hidden="true"/><span>有更新</span>
    </button>,updateHost);
  }
  const failed=reload.phase==='failed';
  const title=failed?'本次重载未完成':busy?'正在准备安全重载':value.phase==='expired'?'当前页面需要安全重载':update?'工作台界面已有更新':'界面资源待核实';
  const message=reload.error??(reload.phase==='preparing'?(reload.participant?'正在核对：'+reload.participant:'正在核对窗口与恢复入口…'):reload.phase==='committing'?'正在保存窗口恢复记录…':reload.phase==='reloading'?'窗口记录已确认，等待新页面。':value.message||'工作台会先检查保存状态，重载后恢复窗口。临时演示内容会重置。');
  function later(){
    setOpened(null);documentReload.dismissFailure();
    if(update)requestAnimationFrame(()=>updateHost?.querySelector('button')?.focus({preventScroll:true}));
  }
  return <div className="ksf-frontend-notice" data-ksf-reload-controls="" role={failed||value.phase==='expired'?'alert':'status'}>
    <strong>{title}</strong><span>{message}</span>
    <div className="ksf-frontend-notice-actions">
      {busy?reload.phase==='reloading'
        ?<button onClick={()=>documentReload.continueCurrentPage()}>取消跳转，继续当前页面</button>
        :<button onClick={()=>documentReload.cancelPreparation()}>取消本次重载</button>
        :<>
          <button autoFocus={!!update&&!failed} className="is-primary" disabled={recovery.phase!=='ready'||!recovery.supported||!!recovery.record} onClick={()=>void documentReload.request(value.reloadRequired?'upgrade':'reload')}>检查并安全重载</button>
          {(failed||update)&&<button onClick={later}>{failed?'继续当前页面':'稍后再说'}</button>}
        </>}
    </div>
  </div>;
}
