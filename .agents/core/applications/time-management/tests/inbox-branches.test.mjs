import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../domain/model.mjs';
import {inboxAssessment} from '../domain/inbox.mjs';

function fixture(){
 const initial=m.initial(),all={...initial,settings:Object.fromEntries(initial.settings.map(x=>[x.id,x])),tags:[],tasks:[]},ids={};
 for(const [name,options]of Object.entries({'可行动吗':['需要行动','将来也许','参考资料','无用垃圾'],'如何行动':['下一步行动','安排为项目','指派给他人','日程表任务','2分钟做完'],'和谁做':['自己','和家人'],'精力深度':['碎片','专注'],'指派给':['同事']})){
  const root=m.tag(name);all.tags.push(root);ids[name]=root.id;for(const name of options){const tag=m.tag(name);tag.parentId=root.id;all.tags.push(tag);ids[name]=tag.id;}
 }
 const task=m.task('普通任务');task.container={kind:'project',id:all.settings.organization.roles.noProject};all.tasks.push(task);
 const tags=(...names)=>task.tagIds=names.map(n=>ids[n]);
 const codes=()=>inboxAssessment(all)(task).reasons.map(r=>r.code);
 return {all,task,tags,codes,ids};
}
const day={kind:'date',value:'2026-12-03'};
test('ordinary action needs a plan and estimate; defer and deadline never substitute',()=>{
 const f=fixture();f.tags('需要行动','下一步行动','自己','专注');f.task.deferDate=day;f.task.dueDate=day;
 assert.deepEqual(f.codes(),['plan','estimate']);f.task.plannedDate=day;assert.deepEqual(f.codes(),['estimate']);f.task.estimatedMinutes=30;assert.deepEqual(f.codes(),[]);f.task.deferDate=null;assert.deepEqual(f.codes(),[]);
 f.tags('需要行动','安排为项目','自己','专注');assert.deepEqual(f.codes(),[]);
});
test('the hospital calendar is organized by a real interval, not a guessed duration or title',()=>{
 const f=fixture();f.task.name='周四和成妈去医院检查肠胃';f.tags('需要行动','日程表任务');f.task.plannedDate=day;
 assert.deepEqual(f.codes(),['appointment']);
 const block={id:'hospital',source:{taskId:f.task.id,type:'task'},state:'active',allDay:false,start:{kind:'floating',value:'2026-12-03T08:00:00'},end:{kind:'floating',value:'2026-12-03T10:00:00'}};f.all.timetable.busyBlocks.push(block);
 assert.deepEqual(f.codes(),[]);assert.equal(f.task.estimatedMinutes,null);assert.equal(f.task.deferDate,null);
 block.state='cancelled';assert.deepEqual(f.codes(),['appointment']);block.state='active';
 block.allDay=true;block.start=day;block.end={kind:'date',value:'2026-12-04'};assert.deepEqual(f.codes(),[]);
});
test('delegation needs the person and follow-up, without unrelated personal energy requirements',()=>{
 const f=fixture();f.tags('需要行动','指派给他人');assert.deepEqual(f.codes(),['tag:assignee','followUp']);
 f.tags('需要行动','指派给他人','同事');f.task.plannedDate=day;assert.deepEqual(f.codes(),['followUp']);f.task.deferDate=day;assert.deepEqual(f.codes(),[]);
});
test('disposition branches remain until actually handled, while a routed future item has no schedule requirements',()=>{
 const f=fixture();for(const [tag,code]of [['无用垃圾','disposition:trash'],['参考资料','disposition:reference'],['将来也许','future']]){f.tags(tag);assert.deepEqual(f.codes(),[code]);}
 f.task.container.id=f.all.settings.organization.roles.week;assert.deepEqual(f.codes(),[]);
 f.task.container.id=f.all.settings.organization.roles.noProject;f.tags('需要行动','2分钟做完');assert.deepEqual(f.codes(),['disposition:twoMinute']);f.task.status='completed';assert.deepEqual(f.codes(),[]);
});
test('unrelated tags, group roots and contradictory decisions cannot bypass classification',()=>{
 const f=fixture();f.tags('自己');assert.deepEqual(f.codes(),['tag:actionable']);f.tags('可行动吗');assert.deepEqual(f.codes(),['tag:actionable']);
 f.tags('需要行动','将来也许');assert.deepEqual(f.codes(),['classification']);f.tags('需要行动');assert.deepEqual(f.codes(),['tag:actionType']);
 f.tags('需要行动','下一步行动','日程表任务');assert.deepEqual(f.codes(),['actionType']);
});
test('every actionable branch still needs project membership, including already scheduled Inbox tasks',()=>{
 const f=fixture();f.tags('需要行动','下一步行动','自己','专注');f.task.plannedDate=day;f.task.estimatedMinutes=15;f.task.container={kind:'inbox'};
 const assessment=inboxAssessment(f.all)(f.task);assert.equal(assessment.collected,true);assert.deepEqual(assessment.reasons.map(r=>r.code),['project']);
});
