import {siblingMove} from './sidebar-menu-model.mjs';
export function taskSiblings(task,tasks){return tasks.filter(t=>t.container.kind===task.container.kind&&(t.container.id||null)===(task.container.id||null)).sort((a,b)=>a.order-b.order);}
export function taskMoveOrder(task,tasks,delta){const rows=taskSiblings(task,tasks).map(t=>({...t,parentId:null}));return siblingMove(rows,{...task,parentId:null},delta);}
export function previousSibling(task,tasks){const rows=taskSiblings(task,tasks),at=rows.findIndex(t=>t.id===task.id);return at>0?rows[at-1]:null;}
