import React,{useEffect,useRef} from 'react';
import {Plus,Trash2} from 'lucide-react';
import {Table} from '@ksf/sdk/table';
import {useApp} from './state';
import {Data,tagPath} from './shared';
import {Button,TextField,TextArea,Select,Checkbox} from './components';
import {standardSlots} from '../domain/calendar-periods.mjs';
import {standardProfileOptions} from './time-calendar-model.mjs';
import {preferenceSummary,referenceOptions,patchPreference,profileTarget} from './matching-preferences-model.mjs';
import './matching-preferences.css';
export function MatchingPreferences({value,onChange}:{value:Data,onChange:(value:Data)=>void}){
 const a=useApp(),items:Data[]=value.items||[],selected=items.find(x=>x.id===a.ui.matchingPreferenceId)||items[0],nameInput=useRef<HTMLInputElement>(null),focusNew=useRef(false);
 const select=(id:string)=>a.updateUi({matchingPreferenceId:id});
 useEffect(()=>{if(focusNew.current){nameInput.current?.focus();nameInput.current?.select();focusNew.current=false;}},[selected?.id]);
 const patch=(id:string,next:Data)=>onChange(patchPreference(value,id,next));
 const profiles=standardProfileOptions(a.w.timetable,[selected?.target?.profileId]);
 if(selected?.target?.profileId&&!profiles.some((x:Data)=>x.value===selected.target.profileId))profiles.push({value:selected.target.profileId,label:'原作息已不存在'});
 const slots=selected?.target?.profileId?standardSlots(a.w.timetable,selected.target.profileId):[];
 const add=()=>{const id=crypto.randomUUID();focusNew.current=true;onChange({...value,items:[...items,{id,name:'新偏好',enabled:true,conditions:{},target:{profileId:null,slotId:null},note:''}]});select(id);};
 return <div className="matching-preferences">
  <div className="matching-preferences-toolbar"><p className="help">安排时的参考建议，可随时调整。</p><Button size="small" onClick={add}><Plus size={14}/>添加偏好</Button></div>
  <Table label="偏好列表" rows={items} getId={(item:Data)=>item.id} selectedIds={selected?[selected.id]:[]} onRowClick={(item:Data)=>select(item.id)} size="small" tableLayout="fixed" columns={[
   {id:'enabled',header:'采用',width:52,cell:(item:Data)=><span onClick={e=>e.stopPropagation()}><Checkbox aria-label={'采用 '+(item.name||'未命名偏好')} checked={item.enabled} onCheckedChange={checked=>patch(item.id,{enabled:checked===true})}/></span>},
   {id:'name',header:'偏好',cell:(item:Data)=><button className="matching-preference-name" aria-pressed={selected?.id===item.id} onClick={()=>select(item.id)}>{item.name||'未命名偏好'}</button>},
   {id:'scope',header:'适用范围',cell:(item:Data)=>preferenceSummary(item,a.w).scope},
   {id:'time',header:'推荐时段',cell:(item:Data)=>preferenceSummary(item,a.w).time}
  ]} empty={<div className="matching-preferences-empty">尚无偏好，添加一项开始。</div>}/>
  {selected&&<section className="matching-preference-editor" aria-label="偏好详情">
   <div className="matching-preference-heading"><h2>偏好详情</h2><Button size="small" variant="text" tone="danger" onClick={()=>{const index=items.findIndex(x=>x.id===selected.id);onChange({...value,items:items.filter(x=>x.id!==selected.id)});select(items[index+1]?.id||items[index-1]?.id||'');}}><Trash2 size={13}/>移除偏好</Button></div>
   <TextField ref={nameInput} size="small" label="偏好说明" value={selected.name} onValueChange={name=>patch(selected.id,{name})}/>
   <div className="matching-preference-fields">
    <Select size="small" label="适用项目" value={selected.conditions?.projectId||''} options={[{value:'',label:'不限项目'},...referenceOptions(a.w.projects,selected.conditions?.projectId,'原项目已不存在')]} onValueChange={projectId=>patch(selected.id,{conditions:{...selected.conditions,projectId:projectId||null}})}/>
    <Select size="small" label="适用标签" value={selected.conditions?.tagId||''} options={[{value:'',label:'不限标签'},...referenceOptions(a.w.tags.map((t:Data)=>({...t,name:tagPath(t.id,a.w.tags)})),selected.conditions?.tagId,'原标签已不存在')]} onValueChange={tagId=>patch(selected.id,{conditions:{...selected.conditions,tagId:tagId||null}})}/>
    <Select size="small" label="参考标准作息" value={selected.target?.profileId||''} options={[{value:'',label:'仅作文字参考'},...profiles]} onValueChange={profileId=>patch(selected.id,{target:profileTarget(selected.target,profileId)})}/>
    <Select size="small" label="推荐时段" value={selected.target?.slotId||''} options={[{value:'',label:'未指定具体时段'},...referenceOptions(slots.map((s:Data)=>({...s,name:`${s.start}–${s.end}${s.endDayOffset?'（次日）':''} ${s.purpose||''}`})),selected.target?.slotId,'原时段已不存在')]} onValueChange={slotId=>patch(selected.id,{target:{...selected.target,slotId:slotId||null}})}/>
   </div>
   <TextArea size="small" label="适用情况与依据" value={selected.note||''} onValueChange={note=>patch(selected.id,{note})} autoSize minRows={2}/>
  </section>}
 </div>;
}
