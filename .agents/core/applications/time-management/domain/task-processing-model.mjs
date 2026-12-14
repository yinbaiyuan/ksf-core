/** Shared, deterministic classification and queue rules; safe in the browser. */
export const PROCESS_GROUPS={actionable:'可行动吗',actionType:'如何行动',withWhom:'和谁做',energyDepth:'精力深度',assignee:'指派给'};
export const PROCESS_DEFAULTS={actionable:['需要行动','将来也许','参考资料','无用垃圾'],actionType:['2分钟做完','下一步行动','安排为项目','指派给他人','日程表任务'],withWhom:['自己','和他人'],energyDepth:['碎片','专注','心流-工作','心流-成长'],assignee:['其他人']};
export const PROCESS_BRANCHES={trash:'无用垃圾',future:'将来也许',reference:'参考资料',twoMinute:'两分钟做完',next:'下一步行动',project:'安排为项目',delegated:'指派给他人',calendar:'日程表任务'};
const compact=s=>String(s||'').replace(/\s/g,'');
export function processingGroups(tags,configured={}){
 const map=new Map(tags.map(t=>[t.id,t]));return Object.fromEntries(Object.entries(PROCESS_GROUPS).map(([key,name])=>{const candidates=tags.filter(t=>!t.parentId&&t.name===name),root=configured[key]?map.get(configured[key]):candidates.length===1?candidates[0]:null,children=root?tags.filter(t=>{let p=t.parentId;const seen=new Set();while(p&&!seen.has(p)){if(p===root.id)return true;seen.add(p);p=map.get(p)?.parentId;}return false;}):[];return [key,{root,children:children.filter(t=>t.status==='active')}];}));
}
export function processingTag(groups,key,name){const matches=(groups[key]?.children||[]).filter(t=>compact(t.name)===compact(name));return matches.length===1?matches[0]:null;}
export function processingRequirements(branch){return ['next','project'].includes(branch)?['withWhom','energyDepth']:branch==='delegated'?['assignee']:[];}
export function processingQueueRows(items){return items.filter(t=>t.status==='active'&&!t.effective?.inheritedClosed&&t.container.kind==='inbox').sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));}
export function refreshProcessingQueue(previous,items){
 const roots=processingQueueRows(items),active=new Set(roots.map(t=>t.id)),q=previous||{ids:[],processed:[],skipped:[],currentId:null};const ids=[...q.ids,...roots.map(t=>t.id).filter(id=>!q.ids.includes(id))];const pending=ids.filter(id=>active.has(id)&&!q.processed.includes(id)&&!q.skipped.includes(id));return {...q,ids,currentId:active.has(q.currentId)&&pending.includes(q.currentId)?q.currentId:pending[0]||null};
}
