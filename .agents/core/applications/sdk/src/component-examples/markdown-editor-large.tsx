import {useRef,useState} from 'react';
import {View} from '@ksf/sdk/view';
import {Button} from '@ksf/sdk/button';
import {MarkdownEditor,type MarkdownEditorHandle} from '@ksf/sdk/markdown-editor';
export function MarkdownEditorLargeExample(){
 const [text,setText]=useState('长文性能示例。\n'),[timing,setTiming]=useState(''),ref=useRef<MarkdownEditorHandle>(null);
 function load(size:number){const start=performance.now();const line='这是一段用于核对长文输入、滚动和模式切换的测试正文。\n';setText(('## 长文样本\n'+line.repeat(Math.ceil(size/line.length))).slice(0,size));requestAnimationFrame(()=>requestAnimationFrame(()=>setTiming('载入到绘制 '+Math.round(performance.now()-start)+'ms')));}
 function edit(){const start=performance.now();ref.current?.insertText('测试');requestAnimationFrame(()=>requestAnimationFrame(()=>setTiming('插入到绘制 '+Math.round(performance.now()-start)+'ms')));}
 return <View style={{width:'100%',minWidth:0}}><View direction="row" gap={6}>{[10000,100000,1000000].map(n=><Button key={n} onClick={()=>load(n)}>{n/10000}万字符</Button>)}<Button onClick={edit}>插入测试字符</Button><span role="status">{timing}</span></View><div style={{height:360}}><MarkdownEditor ref={ref} documentId="large-example" value={text} onChange={setText} layout="pane"/></div></View>;
}
