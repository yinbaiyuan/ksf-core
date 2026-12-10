// Personal viewing state only. Stable project IDs survive renames and archival.
const date=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
export const discoveryId=value=>typeof value==='string'&&value.length>0&&value.length<=512&&!['__proto__','prototype','constructor'].includes(value)&&!/[\x00-\x1f]/.test(value)?value:null;
const entry=(state,id)=>state&&Object.hasOwn(state.projects,id)?state.projects[id]:undefined;
export function validProjectDiscovery(value){
 return value===undefined||object(value)&&value.schemaVersion===1&&(value.baselineAt===null||date(value.baselineAt))&&object(value.projects)&&Object.entries(value.projects).every(([id,p])=>discoveryId(id)&&object(p)&&date(p.firstSeenAt)&&(p.openedAt===null||date(p.openedAt))&&typeof p.afterBaseline==='boolean');
}
export function mergeProjectDiscovery(...states){
 let result;
 for(const state of states){
  if(!state)continue;
  if(!validProjectDiscovery(state))throw Error('新项目提示记录格式无效。');
  if(!result){result={...state,projects:{...state.projects}};continue;}
  const baselineAt=[result.baselineAt,state.baselineAt].filter(Boolean).sort()[0]??null;
  for(const [id,next]of Object.entries(state.projects)){
   const old=entry(result,id);
   result.projects[id]=old?{firstSeenAt:[old.firstSeenAt,next.firstSeenAt].sort()[0],openedAt:[old.openedAt,next.openedAt].filter(Boolean).sort().at(-1)??null,afterBaseline:old.afterBaseline&&next.afterBaseline}:{...next};
  }
  result.baselineAt=baselineAt;
 }
 return result;
}
export function observeProjectDiscovery(preferences,projects,at){
 const previous=preferences.projectDiscovery,state=previous??{schemaVersion:1,baselineAt:null,projects:{}},first=!state.baselineAt;
 const records={...state.projects};
 for(const p of projects){const id=discoveryId(p.id);if(!id)continue;const old=entry(state,id);
  records[id]=old?{...old,afterBaseline:old.afterBaseline&&!first&&p.scope==='current'&&!p.wasArchived}:{firstSeenAt:at,openedAt:null,afterBaseline:!first&&p.scope==='current'&&!p.wasArchived};
 }
 const next={schemaVersion:1,baselineAt:state.baselineAt??at,projects:records};
 return JSON.stringify(previous)===JSON.stringify(next)?preferences:{...preferences,projectDiscovery:next};
}
export function recordProjectOpened(preferences,id,at){
 if(!discoveryId(id))return preferences;
 const state=preferences.projectDiscovery??{schemaVersion:1,baselineAt:null,projects:{}},old=entry(state,id);
 if(old?.openedAt)return preferences;
 return {...preferences,projectDiscovery:{...state,projects:{...state.projects,[id]:old?{...old,openedAt:at}:{firstSeenAt:at,openedAt:at,afterBaseline:false}}}};
}
export function isNewProject(project,state){
 const id=discoveryId(project.id),record=id&&entry(state,id);
 return !!(project.scope==='current'&&state?.baselineAt&&record?.afterBaseline&&!record.openedAt);
}
