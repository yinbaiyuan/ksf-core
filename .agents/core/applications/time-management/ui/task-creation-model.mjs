export const canCreateInList=page=>!['settings','references','review'].includes(page);
export const sameContainer=(a,b)=>a?.kind===b?.kind&&(a.kind==='inbox'||a.id===b.id);

/** @param {{page:string,ui:any,tasks?:any[],visibleIds?:string[],roles?:any}} input
 * @returns {{seed:any,key:string}} */
export function creationContext({page,ui,tasks=[],visibleIds=[],roles={}}){
 const selected=visibleIds.includes(ui.selectedTask)?tasks.find(t=>t.id===ui.selectedTask):null;
 const pool=['week','month','quarter','year'].includes(ui.futureScope)?roles[ui.futureScope]:ui.futureScope==='review'?ui.reviewProjectId:null;
 const projectId=page==='projects'?ui.projectsId:page==='future'?pool:null;
 const container=selected&&(!projectId||selected.effective?.projectId===projectId||selected.container?.kind==='project'&&selected.container.id===projectId)?selected.container:projectId?{kind:'project',id:projectId}:{kind:'inbox'};
 const plannedDate=page==='forecast'&&/^\d{4}-\d{2}-\d{2}$/.test(ui.forecastBucket||'')?{kind:'date',value:ui.forecastBucket}:null;
 const seed={name:'',note:'',container,tagIds:page==='tags'&&ui.tagsId?[ui.tagsId]:[],plannedDate,...(selected&&sameContainer(selected.container,container)?{afterTaskId:selected.id}:{})};
 return {seed,key:'new-task:'+JSON.stringify([page,projectId||null,page==='tags'?ui.tagsId:null,plannedDate,container])};
}

export function creationPayload(value,quick=false){
 const base={name:(value.name||'').trim(),note:value.note||''};
 if(quick)return base;
 return {...base,container:value.container||{kind:'inbox'},tagIds:value.tagIds||[],...(value.plannedDate?{plannedDate:value.plannedDate}:{}),...(value.afterTaskId?{afterTaskId:value.afterTaskId}:{})};
}

export function creationInsertIndex(rows,afterTaskId){
 if(!afterTaskId)return rows.length;
 const at=rows.findIndex(r=>r.task?.id===afterTaskId);
 if(at<0)return rows.length;
 let next=at+1;while(next<rows.length&&rows[next].task&&rows[next].depth>rows[at].depth)next++;
 return next;
}
