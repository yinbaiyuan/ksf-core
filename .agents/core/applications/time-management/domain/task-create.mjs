import {need} from './dates.mjs';

const sameContainer=(a,b)=>a?.kind===b?.kind&&(a.kind==='inbox'||a.id===b.id);

/** Resolve the insertion against the transaction's current siblings, never a UI snapshot. */
export function placeCreatedTask(task,afterTaskId,tasks,put){
 if(afterTaskId==null)return;
 const anchor=tasks.find(t=>t.id===afterTaskId);
 need(typeof afterTaskId==='string'&&anchor&&sameContainer(anchor.container,task.container),'原插入位置已变化，请重新选择位置后保存。','CREATE_POSITION_CHANGED');
 const siblings=tasks.filter(t=>sameContainer(t.container,task.container)).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
 const index=siblings.findIndex(t=>t.id===afterTaskId);
 const position=()=>index+1===siblings.length?siblings[index].order+1:(siblings[index].order+siblings[index+1].order)/2;
 let order=position();
 if(!Number.isFinite(order)||order<=siblings[index].order||index+1<siblings.length&&order>=siblings[index+1].order){
  siblings.forEach((t,i)=>{const next=i*1024;if(t.order!==next){t.order=next;put('tasks',t,t._version);}});
  order=position();
 }
 task.order=order;
}
