import {useState} from 'react';
import {UserRound,CalendarDays,ArrowRight} from 'lucide-react';
import {ProjectStatusMark} from './project-status-mark';
import {Button} from '@ksf/sdk/button';
import {DescriptionList} from '@ksf/sdk/description-list';
import {Form} from '@ksf/sdk/form';
import {Fields,Fold,Status,fieldLabels,labels,ProjectName} from './project-components';
import {ReferenceLink} from './references-view';
import {objectMetadata,objectMetadataEdit} from './object-file-model.js';
import {objectLabel} from './hierarchy-model.js';

const captions:Record<string,string>={...fieldLabels,updated:'更新时间',created:'创建时间',governance_schema:'数据格式',kind:'对象类型',project:'所属项目',milestone:'所属里程碑',subject:'复盘对象',review_ref:'复盘原件',verification:'复核记录',criterion_results:'逐项复核记录',milestones:'里程碑索引',tasks:'任务索引',task_code:'任务编号'};
export function ObjectMetadata({document,model,onOpen,onObject,editing,readOnly}:{document:any;model:any;onOpen:(reference:any)=>void;onObject:(path:string)=>void;editing:boolean;readOnly:boolean}){
 const [moreOpen,setMoreOpen]=useState(false);
 const m=document.metadata,fields=objectMetadata(m,{editing}),record=model.getSnapshot().record;
 function change(next:any){const edit=objectMetadataEdit(m,next);model.edit(document.path,(d:any)=>{d.metadata=edit.metadata;},{verification:edit.verification});}
 const value=(item:any,key:string):any=>{
  if(item===null||item===undefined||item==='')return <span className="project-muted">—</span>;
  if((key==='updated'||key==='created')&&typeof item==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(item)&&Number.isFinite(Date.parse(item))){
   return <time dateTime={item} title={item}>{new Date(item).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})}</time>;
  }
  if(key==='status')return <Status value={String(item)}/>;
  if(typeof item==='boolean')return item?'是':'否';
  if(typeof item!=='object')return <span className="project-property-text">{['kind','commitment','priority','numbering_mode','work_type','mode','phase','outcome','result','state','resume_status'].includes(key)?labels[String(item)]??String(item):String(item)}</span>;
  if(Array.isArray(item))return item.length?<Fold lazy title={'展开 '+item.length+' 项'}>{()=><ol className="project-property-list">{item.map((entry:any,index:number)=><li key={index}>{value(entry,key)}</li>)}</ol>}</Fold>:<span className="project-muted">空列表</span>;
  const target=item.id&&[record.project,...record.documents].find((d:any)=>d.path===item.path&&d.metadata.id===item.id);
  if(target)return <><Button size="small" variant="text" onClick={()=>onObject(target.path)}>{objectLabel(target)}</Button><Fold lazy title="引用属性">{()=>properties(Object.entries(item).map(([key,value])=>({key,value})))}</Fold></>;
  if(item.path||item.url)return <><ReferenceLink reference={item} onOpen={onOpen}/>{Object.keys(item).length>1&&<Fold lazy title="引用属性">{()=>properties(Object.entries(item).map(([key,value])=>({key,value})))}</Fold>}</>;
  return properties(Object.entries(item).map(([key,value])=>({key,value})));
 };
 const properties=(entries:any[])=> <DescriptionList columns={1} size="small" items={entries.map(({key,value:item})=>({id:key,label:captions[key]??key,content:value(item,key)}))}/>;
 if(editing)return <Form disabled={readOnly} className="project-editor" onCommit={()=>model.save()} onCompositionStart={()=>model.composition(true)} onCompositionEnd={()=>model.composition(false)} onKeyDown={event=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='s'&&!event.nativeEvent.isComposing){event.preventDefault();void model.save();}}}><Fields value={Object.fromEntries(fields.primary.map(({key,value}:any)=>[key,value]))} disabled={readOnly} options={{status:record.stateModel?.states?.[m.kind]??[m.status]}} onChange={next=>change(next)}/><Fold initial={moreOpen} title={'其他属性（'+fields.other.length+'）'}><Fields value={Object.fromEntries(fields.other.map(({key,value}:any)=>[key,value]))} disabled={readOnly} options={{status:record.stateModel?.states?.[m.kind]??[m.status]}} onChange={next=>change(next)}/></Fold></Form>;
 const present=(key:string)=>Object.hasOwn(m,key)&&m[key]!=null&&m[key]!=='';
 const more=[...fields.primary.filter(({key})=>key!=='short_name'&&!present(key)),...fields.other];
 return <div className="project-object-properties">
  <header className="project-summary">
   <h1><ProjectName name={m.name} shortName={m.kind==='project'?m.short_name:undefined}/></h1>
   {present('description')&&<div className="project-summary-description">{value(m.description,'description')}</div>}
   <div className="project-summary-facts">
    {present('status')&&<span className="project-summary-state">
     <ProjectStatusMark key={document.path+'-'+m.status} status={m.status}/>{labels[m.status]??m.status}
    </span>}
    {present('owner')&&<div title="负责人"><UserRound size={15} aria-label="负责人"/>{value(m.owner,'owner')}</div>}
    {present('updated')&&<div title="更新时间"><CalendarDays size={15} aria-label="更新时间"/>{value(m.updated,'updated')} 更新</div>}
   </div>
  </header>
  {present('next_action')&&<div className="project-next-action">
   <strong><ArrowRight size={15} aria-hidden="true"/>下一步</strong>
   <div>{value(m.next_action,'next_action')}</div>
  </div>}
  {more.length>0&&<Fold lazy initial={moreOpen} onExpandedChange={setMoreOpen} title={'其他属性（'+more.length+'）'}>{()=>properties(more)}</Fold>}
 </div>;
}
