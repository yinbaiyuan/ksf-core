import {useState} from 'react';
import {View} from '@ksf/sdk/view';
import {MarkdownEditor} from '@ksf/sdk/markdown-editor';
export function MarkdownEditorTablesExample(){
 const [text,setText]=useState('## 一次集中拍摄\n\n| 镜头 | 要取得的证据 | 状态 |\n| --- | --- | --- |\n| S01 | 安装位置和视野 | 待拍摄 |\n| S02 | 同时钟规则日志 | 待取得 |\n\n点击表格单元格编辑，Tab移动。粘贴表格后可撤销。\n');
 return <View style={{minWidth:0,width:'100%'}}><MarkdownEditor documentId="example-table" value={text} onChange={setText}/><details><summary>查看实际Markdown</summary><pre style={{whiteSpace:'pre-wrap'}}>{text}</pre></details></View>;
}
