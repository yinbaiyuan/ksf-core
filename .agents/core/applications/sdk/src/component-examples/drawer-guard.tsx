import {useState} from 'react';
import {Drawer} from '@ksf/sdk/drawer';
import {TextField} from '@ksf/sdk/text-field';
import {Checkbox} from '@ksf/sdk/checkbox';
import {Button} from '@ksf/sdk/button';
import '@ksf/sdk/component-examples/catalog-examples.css';
export function DrawerGuardExample(){
 const [open,show]=useState(false),[drag,allowDrag]=useState(false),[draft,edit]=useState('');
 const [warn,guard]=useState(false);
 return <div className="ksf-demo-stack">
   <Checkbox label="开启向外拖动关闭" checked={drag} onCheckedChange={allowDrag}/>
   <Button indicator="drawer" onClick={()=>show(true)}>编辑项目资料</Button>
   <Drawer open={open} title="项目资料" resizable dragToClose={drag} closeOnOutside={false} closeOnEscape={false}
     onClose={()=>{if(draft){guard(true);return false;}show(false);guard(false);}}>
     <TextField autoFocus label="本地草稿" value={draft} onValueChange={edit}/>
     <p>{drag?'向右拖动标题栏的把手可请求关闭。':'通过关闭按钮退出。'}左边缘可调节宽度。</p>
     {warn&&<div role="alert">仍有修改，已保留草稿。<Button onClick={()=>{guard(false);edit('');show(false);}}>放弃并关闭</Button></div>}
   </Drawer>
 </div>;
}
