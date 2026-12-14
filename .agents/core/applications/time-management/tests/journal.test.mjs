import test from 'node:test';
import assert from 'node:assert/strict';
import {completedToday,projectInk} from '../ui/desk/journal.mjs';

test('the journal shows each still completed task once and keeps work dates separate',()=>{
 const date='2026-12-14';
 const receipt=(taskId,time,currentStatus='completed')=>({taskId,currentStatus,completionDate:{kind:'datetime',value:date+'T'+time+':00Z'}});
 const w={date,tasks:['a','b','c','d'].map(id=>({id,status:id==='d'?'active':'completed'})),
   execution:{completed:[receipt('a','08:00'),receipt('b','09:00'),receipt('a','10:00'),receipt('c','11:00','active'),receipt('d','12:00'),receipt('deleted','11:00')]}};
 const result=completedToday(w,date);
 assert.deepEqual(result.map(item=>item.task.id),['a','b']);
 assert.equal(result[0].when.value,date+'T10:00:00Z');
 assert.deepEqual(completedToday(w,'2026-12-15'),[]);
 assert.deepEqual(completedToday({date},date),[]);
});
test('project colors do not change with the surrounding list',()=>{
 const ids=['alpha','beta','gamma','delta'];
 assert.deepEqual([...ids].reverse().map(projectInk).reverse(),ids.map(projectInk));
 assert.equal(projectInk(null),'neutral');
 assert.ok(new Set(ids.map(projectInk)).size>1);
});
