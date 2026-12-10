import {Dialog} from '@ksf/sdk/dialog';
import {Button} from '@ksf/sdk/button';
import {TextArea} from '@ksf/sdk/text-area';
import {InlineAlert} from '@ksf/sdk/inline-alert';
import {labels} from './project-components';
const explanation=(b:any)=>b.code==='PROJECT_ARCHIVE_CHILD'?`子项目「${b.path?.split('/').at(-2)||'未命名'}」尚未结束，请先归档该子项目，或调整归属后再归档本项目。`:b.message;
export function ProjectLifecycleView({model,state}:{model:any;state:any}){
 const archive=state.operation==='archive',p=state.preview,waiting=!!state.pending,locked=state.busy||waiting||state.receiptIssue;
 const blockers=(p?.blockers??[]).filter((b:any)=>!(p.needsPause&&b.code==='PROJECT_ARCHIVE_STATE'));
 const action=waiting?`核对${state.pending.kind==='pause'?'暂停':archive?'归档':'恢复'}结果`:state.checking?'正在检查…':p?.needsPause?'暂停项目后继续':archive?'确认归档':'恢复项目';
 return <Dialog className="project-lifecycle-dialog" open={state.open} title={archive?'归档项目':'恢复项目'} width={520} centered onClose={()=>model.close()} footer={<>
  <Button disabled={locked} onClick={()=>model.close()}>返回项目</Button>
  {!waiting&&(state.error||blockers.length>0)&&<Button disabled={state.busy||state.checking} onClick={()=>void model.inspect()}>重新检查</Button>}
  <Button tone="primary" loading={state.busy} disabled={state.receiptIssue||state.checking||!waiting&&(!p||!p.allowed&&!p.needsPause)} onClick={()=>void(p?.needsPause&&!waiting?model.pause():model.commit())}>{action}</Button>
 </>}>
  <div className="project-lifecycle-content">
   <div className="project-lifecycle-object"><strong>{p?.project.title||state.selected?.title||state.selected?.name||'当前项目'}</strong>{p?.project.status&&<span>{labels[p.project.status]??p.project.status}</span>}</div>
   <p className="project-lifecycle-intro">{archive?'项目文件会完整保留，归档后只读；不会将任务标记为完成。':'项目将回到当前列表，文件与任务记录保留；恢复不会自动开始任务。'}</p>
   <div className="project-lifecycle-destination"><span>{archive?'归档后在哪里找':'恢复到哪里'}</span><strong>{archive?'全部项目 → 已归档':'全部项目 → 当前项目'}</strong></div>
   <TextArea label="备注（可选）" placeholder={archive?'例如：暂时搁置，需要时再恢复':'例如：重新纳入近期工作'} value={state.reason} disabled={locked} onValueChange={(v:string)=>model.setReason(v)} rows={2}/>
   {state.checking&&<p className="project-lifecycle-checking" role="status">正在检查项目位置与归档条件…</p>}
   {p?.needsPause&&<InlineAlert tone="warning" heading="先暂停，再归档">当前状态为{labels[p.project.status]??'进行中'}，归档前需先暂停。暂停会保留当前环节和下一步；暂停完成后，再确认归档。点击“返回项目”不会撤销已经完成的暂停。</InlineAlert>}
   {blockers.length>0&&<InlineAlert tone="warning" heading={archive?'归档前需要处理':'恢复前需要处理'}><ul className="project-lifecycle-issues">{blockers.map((b:any,i:number)=><li key={i}>{explanation(b)}</li>)}</ul></InlineAlert>}
   {state.error&&<InlineAlert tone="error" heading={waiting?'这次操作的结果还需核对':'暂未完成'}>{state.error}</InlineAlert>}
   {p?.warnings?.length>0&&<details className="project-lifecycle-notes"><summary>相关提示（{p.warnings.length}）</summary><ul>{p.warnings.map((w:any,i:number)=><li key={i}>{w.message}</li>)}</ul></details>}
  </div>
 </Dialog>;
}
