import {useState} from 'react';
import {Button} from '@ksf/sdk/button';
import {Checkbox} from '@ksf/sdk/checkbox';
import {Dialog} from '@ksf/sdk/dialog';
import {TextField} from '@ksf/sdk/text-field';
import '@ksf/sdk/component-examples/catalog-examples.css';
export function DialogFormExample(){
  const [name,save]=useState('智能照明方案'),[draft,edit]=useState(name);
  const [open,show]=useState(false),[fail,simulate]=useState(false),[message,report]=useState('');
  return <div className="ksf-demo-stack">
    <strong>{name}</strong>
    <div className="ksf-demo-options">
      <Button indicator="dialog" onClick={()=>{edit(name);report('');show(true);}}>重命名项目</Button>
      <Checkbox label="模拟一次失败" checked={fail} onCheckedChange={simulate}/>
    </div>
    <output role="status">{message||'修改仅在本页生效'}</output>
    <Dialog title="重命名项目" open={open} confirmLabel="保存" errorMessage="模拟保存失败，草稿已保留，请重试。"
      onClose={reason=>{show(false);report(reason==='confirm'?'已在本页保存':'已取消修改');}}
      onConfirm={async signal=>{
        if(!draft.trim())return false;
        await new Promise(resolve=>setTimeout(resolve,450));
        if(signal.aborted)return false;
        if(fail){simulate(false);throw new Error('模拟保存失败');}
        save(draft.trim());
      }}>
      <TextField label="项目名称" autoFocus value={draft} onValueChange={edit} onKeyDown={e=>{
        if(e.key==='Enter' && e.nativeEvent.isComposing)e.stopPropagation();
      }}/>
      {!draft.trim()&&<p role="alert">请输入项目名称。</p>}
    </Dialog>
  </div>;
}
