import {useState} from 'react';
import {View} from '@ksf/sdk/view';
import {MarkdownEditor} from '@ksf/sdk/markdown-editor';
export function MarkdownEditorMultipleExample(){
 const [a,setA]=useState('## 左边的工作稿\n这一份可编辑。\n'),[b,setB]=useState('## 采用版\n这一份只读，保持原样。\n');
 return <View gap={12} style={{minWidth:0,width:'100%'}}><MarkdownEditor documentId="multiple-a" label="工作稿示例" value={a} onChange={setA}/><MarkdownEditor documentId="multiple-b" label="只读示例" value={b} onChange={setB} readOnly defaultMode="preview"/></View>;
}
