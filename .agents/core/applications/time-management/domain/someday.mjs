/** Shelving is a fresh decision, not an execution plan with a different project. */
export function resetForSomeday(task,timetable,tagIds=[]){
 task.tagIds=[...tagIds];task.flagged=false;
 for(const field of ['deferDate','plannedDate','dueDate','estimatedMinutes','repetitionRule'])task[field]=null;
 delete task.schedule;
 let changed=false;
 for(const block of timetable.busyBlocks)if(block.state==='active'&&block.source?.taskId===task.id){block.state='cancelled';changed=true;}
 return changed;
}
