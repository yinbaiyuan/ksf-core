import {useMemo,useState,type ReactNode} from 'react';
import {MarkdownEditor} from '@ksf/sdk/markdown-editor';
import {WindowContext,useWindowContext} from '@ksf/sdk/window-context';
import {useSettingsDraft} from './settings-controls';
import './collaboration-editor.css';

interface Props {
 documentId:string; value:string; onChange:(text:string)=>void; onSave:()=>Promise<void>;
 onDiscard:()=>Promise<unknown>; dirty:boolean; readOnly:boolean; blocked:boolean; status:string; feedback:ReactNode;
}

export default function CollaborationEditor(props:Props){
 const {documentId,value,onChange,dirty,readOnly,blocked,status,feedback}=props;
 const [composing,setComposing]=useState(false),[pending,setPending]=useState(false);
 const [discarding,setDiscarding]=useState(false);
 const [host,setHost]=useState<HTMLElement|null>(null);
 const parent=useWindowContext();
 // Bound the SDK's focus mode to the writing area, including after a resize.
 const context=useMemo(()=>({...parent,contentHost:host}),[parent,host]);
 const busy=composing||pending||discarding;
 useSettingsDraft(false,busy);
 const locked=blocked||readOnly||discarding;
 const canSave=dirty&&!locked&&!busy&&status!=='conflict';
 const save=async()=>{if(canSave)await props.onSave();};
 const discard=async()=>{
  if(busy||locked)return;
  setDiscarding(true);
  try{await props.onDiscard();}finally{setDiscarding(false);}
 };
 return <section className="collaboration-sheet">
  {feedback&&<div className="collaboration-feedback">{feedback}</div>}
  <div ref={setHost} className="collaboration-document">
   <WindowContext.Provider value={context}>
    <MarkdownEditor documentId={documentId} label={documentId==='collaboration.user'?'用户协作设定正文':'Agent 协作设定正文'}
     layout="pane" value={value} onChange={onChange} readOnly={locked}
     onSaveRequest={save} onCompositionChange={setComposing} onPendingResourcesChange={setPending}
     actions={dirty&&!readOnly?[
      {id:'discard',label:'放弃修改',disabled:busy||locked,onAction:discard},
      {id:'save',label:status==='saving'?'正在保存…':'保存',disabled:!canSave,onAction:save},
     ]:undefined}
     toolbarExtra={!dirty||readOnly?<span role="status">{readOnly?'只读':'已保存'}</span>:null}/>
   </WindowContext.Provider>
  </div>
 </section>;
}
