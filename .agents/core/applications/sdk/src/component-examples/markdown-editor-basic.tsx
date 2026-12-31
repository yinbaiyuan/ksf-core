import {useState} from 'react';
import {View} from '@ksf/sdk/view';
import {MarkdownEditor} from '@ksf/sdk/markdown-editor';
export function MarkdownEditorBasicExample(){
 const [snapshot,setSnapshot]=useState<string|null>(null);
 const [text,setText]=useState('# 人在客厅，灯为什么自己关了？\n\n## 当前判断\n先核实人的活动、设备上报和关灯命令，再判断问题在哪一层。\n\n- [ ] 取得设备说明\n- [ ] 核对规则和原始日志\n\n**这些仍是待验证的判断。**\n');
 return <View style={{minWidth:0,width:'100%'}}><MarkdownEditor documentId="example-manuscript" value={text} onChange={setText} heading="共用底稿" actions={[{id:'snapshot',label:'保存快照',priority:100,onAction:()=>setSnapshot(text)},{id:'restore',label:'恢复快照',priority:30,disabled:snapshot===null,onAction:()=>{if(snapshot!==null)setText(snapshot);}}]}/><small>试着输入一行文字，再点击左侧的撤销和重做。缩窄窗口后，点「⋯」可找到其余工具。正文与快照仅保存在本窗口。</small></View>;
}
