import {memo,useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {Button} from '@ksf/sdk/button';
import {TextField} from '@ksf/sdk/text-field';
import {TextArea} from '@ksf/sdk/text-area';
import {NumberField} from '@ksf/sdk/number-field';
import {Select} from '@ksf/sdk/select';
import {Checkbox,CheckboxGroup} from '@ksf/sdk/checkbox';
import {Accordion} from '@ksf/sdk/accordion';
import {Tag} from '@ksf/sdk/tag';
import type {ContentTone} from '@ksf/sdk/tag';
import {Form} from '@ksf/sdk/form';
import {randomId} from '@ksf/sdk/random-id';
import RichPreview from '@ksf/sdk/apps/rich-preview';
import {useApplicationSDK} from '@ksf/sdk/react';

export const labels:Record<string,string>={sequential:'顺序编号',project:'项目',archived:'已归档',milestone:'里程碑',task:'任务',planned:'未开始',active:'进行中',in_progress:'进行中',review:'待验收',completed:'已完成',cancelled:'已取消',paused:'已暂停',blocked:'受阻',backlog:'待梳理',ready:'待开始',candidate:'候选',next:'接下来',now:'当前承诺',delivery:'交付',acceptance:'验收与补证',draft:'草稿',pending:'待核对',passed:'通过',failed:'未通过',adopted:'已采用',proposed:'待决定',superseded:'已替代',finite:'有限交付',ongoing:'持续迭代',definition:'定方案',planning:'拆计划',execution:'管执行',high:'高',normal:'常规',low:'低'};
export const objectStatusTones:Record<string,ContentTone>={active:'primary',in_progress:'primary',completed:'success',review:'warning',paused:'warning',blocked:'danger'};
export const fieldLabels:Record<string,string>={numbering_mode:'编号方式',name:'名称',short_name:'项目简称',title:'标题',text:'内容',description:'说明',purpose:'目标',scope:'范围',summary:'当前判断',successCriteria:'成功标准',status:'状态',state:'状态',owner:'负责人',next_action:'下一步',nextAction:'下一步',blocker:'阻塞原因',resume_condition:'恢复条件',resume_status:'暂停前环节',status_reason:'状态原因',commitment:'承诺',work_type:'任务用途',priority:'优先级',priority_reason:'优先级理由',priorityReason:'优先级理由',due_date:'期限',dueDate:'期限',criteria:'完成条件',goals:'目标',goal_ids:'关联目标',goalIds:'关联目标',depends_on:'硬依赖',dependsOn:'硬依赖',risks:'风险',decisions:'决定',rationale:'理由与依据',impact:'影响',response:'应对行动',reviewTrigger:'复核触发条件',review_trigger:'复核触发条件',reviewedAt:'复核时间',reviewed_at:'复核时间',reviewer:'复核者',result:'复核结果',outcome:'复盘结论',path:'原件路径',url:'网页地址',version:'记录版本',role:'记录用途',context_refs:'参考资料引用',result_refs:'结果引用',level:'管理强度',mode:'项目方式',phase:'当前环节',currentStageId:'当前阶段',task_stages:'任务推进阶段',code:'阶段字母',exit_criteria:'退出条件',goal:'目标',links:'关联入口',stageId:'所属阶段',items:'工作事项',stages:'阶段成果',acceptance:'验收条件',parent_project:'父项目',child_projects:'子项目',focus_milestones:'关注里程碑',focus_tasks:'关注任务',id:'稳定标识'};
const choices:Record<string,string[]>={numbering_mode:['sequential'],status:['planned','active','paused','review','completed','cancelled'],commitment:['candidate','next','now'],work_type:['delivery','acceptance'],priority:['high','normal','low'],resume_status:['planned','active','review'],result:['pending','passed','failed'],outcome:['pending','passed','failed','cancelled'],level:['A','B','C','D'],mode:['finite','ongoing'],phase:['definition','planning','execution']};
export function Status({value}:{value:string}){return <Tag tone={objectStatusTones[value]??'neutral'}>{labels[value]??value??'未标注'}</Tag>;}
function FoldContent({children}:{children:ReactNode|(()=>ReactNode)}){return typeof children==='function'?children():children;}
export function Fold({title,children,initial=false,lazy=false,onExpandedChange}:{title:string;children:ReactNode|(()=>ReactNode);initial?:boolean;lazy?:boolean;onExpandedChange?:(open:boolean)=>void}){return <Accordion appearance="plain" onValueChange={ids=>onExpandedChange?.(ids.includes('content'))} unmountClosed={lazy} defaultValue={initial?['content']:[]} items={[{id:'content',title,content:<FoldContent>{children}</FoldContent>}]}/>;}
export function Markdown({text,path='',open}:{text?:string;path?:string;open?:(path:string)=>void}){const sdk=useApplicationSDK();return text?<RichPreview renderPlantUML={code=>sdk.call<{svg:string;sourceHash:string}>('diagram.render',{code})} text={text} path={path} open={open??(target=>sdk.openApp('markdown',new URLSearchParams({path:target,mode:'read'}).toString()))} allowLocal={()=>false}/>:<p className="project-muted">尚未记录</p>;}
const ReadingMarkdown=memo(Markdown);
// Read-only bodies only. Keep at most three mounted previews in this window so
// returning to a long task does not parse its unchanged Markdown again.
export function CachedMarkdown({text,path,open}:{text:string;path:string;open:(path:string)=>void}){
 const retained=useRef(new Map<string,{path:string;text:string}>()),latestOpen=useRef(open);latestOpen.current=open;
 const onOpen=useCallback((target:string)=>latestOpen.current(target),[]);
 const existing=retained.current.get(path);
 retained.current.delete(path);retained.current.set(path,existing?.text===text?existing:{path,text});
 while(retained.current.size>3)retained.current.delete(retained.current.keys().next().value!);
 return <>{[...retained.current.values()].map(entry=><div key={entry.path} hidden={entry.path!==path}><ReadingMarkdown text={entry.text} path={entry.path} open={onOpen}/></div>)}</>;
}
export function ProjectName({name,shortName,toolbar=false}:{name:string;shortName?:unknown;toolbar?:boolean}){
 const alias=typeof shortName==='string'?shortName.trim():'';
 if(!alias||alias===name)return <>{name}</>;
 const suffix=<small className="project-name-alias">（{alias}）</small>;
 if(toolbar)return <span className="project-toolbar-name"><span>{name}</span>{suffix}</span>;
 return <>{name}{suffix}</>;
}
export function Block({title,children}:{title:string;children:ReactNode}){return <section className="project-block"><h3>{title}</h3>{children}</section>;}

/** Business field composition. Native validation and interaction belong to the SDK. */
export function Fields({value,onChange,disabled=false,options={},omit=[],prefix=''}:{value:any;onChange:(value:any)=>void;disabled?:boolean;options?:Record<string,string[]>;omit?:string[];prefix?:string}){
 if(!value||typeof value!=='object')return null;
 return <div className="project-fields">{Object.entries(value).filter(([key])=>!omit.includes(key)&&!['wip_limit','wipLimit','id','governance_schema','kind','created','updated','basis_digest','digest','user_confirmation','task_counters','task_numbering_history','archive_history','migration'].includes(key)).map(([key,item])=>{
  const caption=fieldLabels[key]??key,label=prefix?prefix+' · '+caption:caption;
  const change=(next:any)=>onChange({...value,[key]:next});
  const locked=disabled||['id','governance_schema','kind','updated','created','task_code','numbering_mode','task_counters','basis_digest','digest','user_confirmation','task_numbering_history','archive_history','migration'].includes(key);
  const values=options[key]??choices[key];
  if(Array.isArray(item))return <Fold key={key} title={caption+'（'+item.length+'）'}><div className="project-array">{item.map((entry:any,index:number)=><div className="project-array-row" key={entry?.id??entry?.criterion_id??index}>{entry&&typeof entry==='object'?<Fields value={entry} onChange={next=>change(item.map((e,i)=>i===index?next:e))} disabled={locked} options={options} prefix={caption}/>:<TextField label={caption+' '+(index+1)} value={String(entry??'')} disabled={locked} onValueChange={next=>change(item.map((e,i)=>i===index?next:e))}/>}<Button size="small" variant="text" disabled={locked} onClick={()=>change(item.filter((_,i)=>i!==index))}>移除{caption}</Button></div>)}<Button disabled={locked} onClick={()=>{
   const templates:Record<string,any>={items:{id:'work_'+randomId(),title:'',goalIds:[],stageId:'',description:'',state:'backlog',commitment:'candidate',priority:'normal',priorityReason:'',owner:'',dueDate:'',dependsOn:[],blocker:'',nextAction:'',acceptance:[],links:[],source:null},stages:{id:'stage_'+randomId(),title:'',goalIds:[],description:'',criteria:[],state:'planned'},acceptance:{id:'criterion_'+randomId(),text:'',result:'pending',evidence:[],reviewer:'',reviewedAt:''},criteria:{id:'criterion_'+randomId(),text:''},goals:{id:'goal_'+randomId(),title:'',successCriteria:''},risks:{id:'risk_'+randomId(),title:'',state:'open',owner:'',impact:'',response:''},decisions:{id:'decision_'+randomId(),title:'',state:'proposed',rationale:'',impact:''},task_stages:{code:'',name:'',purpose:'',exit_criteria:''},context_refs:{path:'',role:''},result_refs:{path:'',role:''},focus_tasks:{id:'',path:''},focus_milestones:{id:'',path:''}};
   const entry=templates[key]??(item[0]&&typeof item[0]==='object'?Object.fromEntries(Object.entries(item[0]).map(([k,v])=>[k,k==='id'?'entry_'+randomId():Array.isArray(v)?[]:typeof v==='number'?0:typeof v==='object'?null:''])):'');change([...item,entry]);
  }}>增加{caption}</Button></div></Fold>;
  if(item&&typeof item==='object')return <Fold key={key} title={caption}><Fields value={item} onChange={change} disabled={locked} options={options}/></Fold>;
  if(typeof item==='boolean')return <Checkbox key={key} label={label} checked={item} disabled={locked} onCheckedChange={change}/>;
  if(typeof item==='number')return <NumberField key={key} label={label} value={item} disabled={locked} onValueChange={v=>change(v??0)}/>;
  if(values)return <Select key={key} label={label} options={[...new Set([...(item?[String(item)]:[]),...values])].map(v=>({value:v,label:labels[v]??v}))} value={String(item??'')} disabled={locked} onValueChange={change}/>;
  if(key==='short_name')return <TextField key={key} label={label} value={String(item??'')} disabled={locked} clearable placeholder="召唤 Agent 时用于对话标题，留空用项目全名" onValueChange={change}/>;
  const long=typeof item==='string'&&(item.includes('\n')||item.length>100)||['next_action','nextAction','blocker','resume_condition','status_reason','description','purpose','summary','scope','rationale','impact','response','text'].includes(key);
  return long?<TextArea key={key} label={label} value={String(item??'')} disabled={locked} minRows={2} onValueChange={v=>change(v||null)}/>:<TextField key={key} label={label} value={String(item??'')} disabled={locked} onValueChange={v=>change(v||null)}/>;
 })}</div>;
}
export function DocumentEditor({document,model,readOnly,fields,includeBody=true,showSave=true}:{document:any;model:any;readOnly:boolean;fields?:string[];includeBody?:boolean;showSave?:boolean}){
 const m=document.metadata,record=model.getSnapshot().record;
 const common=['name','description','status','owner','next_action'],specific=m.kind==='project'?['level','mode','phase','goals','criteria','risks','decisions']:m.kind==='task'?['commitment','priority','priority_reason','due_date','work_type','criteria']:m.kind==='milestone'?['criteria','task_stages']:['outcome'];
 const subset=Object.fromEntries([...common,...specific].filter(key=>key in m&&(!fields||fields.includes(key))).map(key=>[key,m[key]]));
 const links=['task','milestone'].includes(m.kind)?record.documents.filter((d:any)=>['task','milestone'].includes(d.metadata.kind)&&d.metadata.id!==m.id&&d.metadata.id!==m.milestone?.id&&!(m.tasks??[]).some((t:any)=>t.id===d.metadata.id)):null;
 const goals=record.project.metadata.goals??[];
 const set=(key:string,value:any)=>model.edit(document.path,(d:any)=>{d.metadata[key]=value;});
 return <Form disabled={readOnly} onCommit={()=>model.save()} className="project-editor" onCompositionStart={()=>model.composition(true)} onCompositionEnd={()=>model.composition(false)} onKeyDown={event=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='s'&&!event.nativeEvent.isComposing){event.preventDefault();void model.save();}}}>
  <Fields value={subset} disabled={readOnly} options={{status:m.kind==='review'?['draft','completed']:m.kind==='milestone'?['planned','active','paused','review','cancelled']:['planned','active','paused','review','completed','cancelled']}} onChange={metadata=>model.edit(document.path,(d:any)=>{Object.assign(d.metadata,metadata);})}/>
  {m.kind!=='review'&&(!fields||fields.includes('blocker'))&&<Fold title="阻塞、暂停与状态原因"><Fields value={{blocker:m.blocker??null,resume_condition:m.resume_condition??null,status_reason:m.status_reason??null,resume_status:m.resume_status??'planned'}} disabled={readOnly} onChange={next=>model.edit(document.path,(d:any)=>Object.assign(d.metadata,next))}/></Fold>}
  {['milestone','task'].includes(m.kind)&&(!fields||fields.includes('goal_ids'))&&<CheckboxGroup label="关联项目目标" value={m.goal_ids??[]} disabled={readOnly} options={goals.map((g:any)=>({value:g.id,label:g.title}))} onValueChange={ids=>set('goal_ids',ids)}/>}
  {links&&(!fields||fields.includes('depends_on'))&&<CheckboxGroup label="硬依赖" value={(m.depends_on??[]).map((r:any)=>r.id)} disabled={readOnly} options={links.map((d:any)=>({value:d.metadata.id,label:d.metadata.name}))} onValueChange={ids=>set('depends_on',ids.map(id=>{const task=links.find((d:any)=>d.metadata.id===id);return task?{id,path:task.path}:(m.depends_on??[]).find((r:any)=>r.id===id);}))}/>}
  {m.kind==='project'&&(!fields||fields.includes('parent_project')||fields.includes('focus_milestones'))&&<>{(!fields||fields.includes('parent_project'))&&<ParentProject value={m.parent_project} record={record} readOnly={readOnly} onChange={value=>set('parent_project',value)}/ >}{(!fields||fields.includes('focus_milestones'))&&<CheckboxGroup label="关注里程碑" disabled={readOnly} value={(m.focus_milestones??[]).map((r:any)=>r.id)} options={record.documents.filter((d:any)=>d.metadata.kind==='milestone').map((d:any)=>({value:d.metadata.id,label:d.metadata.name}))} onValueChange={ids=>set('focus_milestones',ids.map(id=>{const d=record.documents.find((d:any)=>d.metadata.id===id);return {id,path:d.path};}))}/>}</>}
  {m.kind==='milestone'&&(!fields||fields.includes('focus_tasks'))&&<CheckboxGroup label="关注任务" disabled={readOnly} value={(m.focus_tasks??[]).map((r:any)=>r.id)} options={record.documents.filter((d:any)=>d.metadata.kind==='task'&&d.metadata.milestone?.id===m.id).map((d:any)=>({value:d.metadata.id,label:d.metadata.name}))} onValueChange={ids=>set('focus_tasks',ids.map(id=>{const d=record.documents.find((d:any)=>d.metadata.id===id);return {id,path:d.path};}))}/>}
  {m.kind!=='review'&&(!fields||fields.includes('context_refs')||fields.includes('result_refs'))&&<Fold title="结果与参考资料引用"><ReferenceFields title="结果引用" value={m.result_refs??[]} disabled={readOnly} onChange={value=>set('result_refs',value)}/><ReferenceFields title="参考资料引用" value={m.context_refs??[]} disabled={readOnly} onChange={value=>set('context_refs',value)}/></Fold>}
  {(!fields||fields.includes('other'))&&<Fold title="其他原件信息"><Fields value={Object.fromEntries(Object.entries(m).filter(([key])=>![...common,...specific,'verification','criterion_results','blocker','resume_condition','status_reason','resume_status','goal_ids','depends_on','context_refs','result_refs','parent_project','focus_milestones','focus_tasks','project','milestone','subject','review_ref','tasks','milestones','child_projects','task_code'].includes(key)))} disabled={readOnly} onChange={next=>model.edit(document.path,(d:any)=>Object.assign(d.metadata,next))}/></Fold>}
  {includeBody&&<TextArea label="原始说明" value={document.body} minRows={10} onValueChange={body=>model.edit(document.path,(d:any)=>{d.body=body;})}/>}
  {showSave&&<Button type="submit" variant="solid" tone="primary">保存当前修改</Button>}
 </Form>;
}

function ReferenceFields({title,value,disabled,onChange}:{title:string;value:any[];disabled:boolean;onChange:(value:any[])=>void}){
 const update=(index:number,ref:any)=>onChange(value.map((r,i)=>i===index?ref:r));
 return <Block title={title}>{value.map((ref,index)=><div key={index} className="project-array-row"><Select label="引用类型" value={ref.path!==undefined?'path':'url'} disabled={disabled||!!ref.digest} options={[{value:'path',label:'本地原件'},{value:'url',label:'网页'}]} onValueChange={kind=>update(index,kind==='path'?{path:'',role:ref.role??''}:{url:'',role:ref.role??'',version:''})}/>{ref.path!==undefined?<TextField label="原件路径" value={ref.path} disabled={disabled||!!ref.digest} onValueChange={path=>update(index,{...ref,path})}/>:<><TextField label="网页地址" value={ref.url??''} disabled={disabled} onValueChange={url=>update(index,{...ref,url})}/><TextField label="记录版本或时间" value={ref.version??''} disabled={disabled} onValueChange={version=>update(index,{...ref,version})}/></>}<TextField label="记录用途" value={ref.role??''} disabled={disabled} onValueChange={role=>update(index,{...ref,role})}/>{ref.digest&&<p className="project-muted">固定版本 · {ref.digest}</p>}<Button variant="text" disabled={disabled} onClick={()=>onChange(value.filter((_,i)=>i!==index))}>移除此引用</Button></div>)}<Button disabled={disabled} onClick={()=>onChange([...value,{path:'',role:''}])}>增加{title}</Button></Block>;
}

function ParentProject({value,record,readOnly,onChange}:{value:any;record:any;readOnly:boolean;onChange:(value:any)=>void}){
 const sdk=useApplicationSDK(),[projects,setProjects]=useState<any[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{let alive=true;void sdk.call('list').then((r:any)=>{if(alive)setProjects(r.projects.filter((p:any)=>p.scope==='current'&&(p.path??'项目/'+p.name+'/project.md')!==record.project.path));}).catch((e:any)=>{if(alive)setError(e.message);});return()=>{alive=false;};},[sdk,record.project.path]);
 return <div><Select label="父项目" value={value?.path??''} clearable placeholder="独立项目" disabled={readOnly||busy} options={projects.map(p=>({value:p.path??'项目/'+p.name+'/project.md',label:p.title||p.name}))} onValueChange={async path=>{if(!path){onChange(null);return;}const p=projects.find(p=>(p.path??'项目/'+p.name+'/project.md')===path);if(!p)return;setBusy(true);setError('');try{const r:any=await sdk.call('governance.read',{name:p.name,scope:p.scope});if(!r.valid||r.readOnly||r.project.metadata.governance_schema!==2)throw Error('父项目需要是可编辑的新格式项目。');onChange({id:r.project.metadata.id,path:r.project.path});}catch(e:any){setError(e.message);}finally{setBusy(false);}}}/>{error&&<p role="alert">{error}</p>}</div>;
}
