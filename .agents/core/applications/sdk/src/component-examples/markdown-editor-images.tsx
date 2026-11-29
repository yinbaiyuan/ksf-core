import {useEffect,useMemo,useRef,useState} from 'react';
import {View} from '@ksf/sdk/view';
import {Button} from '@ksf/sdk/button';
import {MarkdownEditor} from '@ksf/sdk/markdown-editor';
export function MarkdownEditorImagesExample(){
 const [text,setText]=useState('## 图片与异步保护\n\n选择、粘贴或拖入图片。此示例只在内存中模拟导入，不上传文件。\n'),[fail,setFail]=useState(false),[readOnly,setReadOnly]=useState(false),[doc,setDoc]=useState(0),files=useRef(new Map<string,string>()),flags=useRef({fail});flags.current={fail};
 useEffect(()=>()=>{for(const url of files.current.values())URL.revokeObjectURL(url);},[]);
 const resources=useMemo(()=>({async uploadImage(file:File,{signal}:{signal:AbortSignal}){
  await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},1500);const abort=()=>{clearTimeout(timer);reject(new DOMException('已取消','AbortError'));};signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();});
  if(flags.current.fail)throw Error('模拟导入失败；关闭失败开关后可重试。');const href='./images/'+crypto.randomUUID();files.current.set(href,URL.createObjectURL(file));return {href,alt:file.name};
 },async resolveImage(href:string){return files.current.get(href)??null;}}),[]);
 return <View style={{minWidth:0,width:'100%'}}><View direction="row" gap={6}><Button onClick={()=>setFail(v=>!v)} aria-pressed={fail}>模拟失败：{fail?'开':'关'}</Button><Button onClick={()=>setReadOnly(v=>!v)}>切换{readOnly?'编辑':'只读'}</Button><Button onClick={()=>{setDoc(v=>v+1);setText('新文档，旧图片结果不得插入。\n');}}>切换文档</Button></View><MarkdownEditor documentId={'image-example-'+doc} value={text} onChange={setText} readOnly={readOnly} resources={resources}/></View>;
}
