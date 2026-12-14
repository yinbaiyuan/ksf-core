import test from 'node:test';
import assert from 'node:assert/strict';
import {destination,detail,nearest,position} from '../src/desktop/time-roam-model.ts';

test('clock dial reserves now and can select every record including tied timestamps',()=>{
  for(const n of [1,2,15,500]){
    assert.equal(nearest(.49,n),0);
    for(let i=0;i<=n;i++)assert.equal(nearest((position(i,n)+1)/2,n),i);
    assert.equal(nearest(-1,n),0);
    assert.equal(nearest(2,0),0);
  }
});
test('time links keep the app date and do not assign a time to date-only plans',()=>{
  const row={kind:'plan' as const,id:'t',taskId:'t',date:'2026-12-15',name:'测试',at:null};
  assert.match(detail(row),/仅指定日期.*未估时/);
  const q=new URLSearchParams(destination(row).search);
  assert.equal(q.get('tmTask'),'t');
  assert.equal(q.get('tmDate'),row.date);
  assert.equal(new URLSearchParams(destination({...row,kind:'busy',id:'b'}).search).get('tmAppointment'),'b');
});
import {fittingPlans,type RecordPoint} from '../src/desktop/time-roam-model.ts';
test('duration comparisons require a real slot and a matching day, respecting time elapsed and known deadlines',()=>{
  const date='2026-12-15',slot:RecordPoint={kind:'free',date,name:'',id:'s',at:0,end:30*60000};
  const plan:RecordPoint={kind:'plan',date,name:'',id:'a',taskId:'a',estimated:25,at:null};
  assert.deepEqual(fittingPlans(slot,[plan],5*60000),[plan]);
  assert.deepEqual(fittingPlans(slot,[plan],5*60000+1),[]);
  assert.deepEqual(fittingPlans(undefined,[plan],0),[]);
  assert.deepEqual(fittingPlans(slot,[plan,{...plan,kind:'due',at:20*60000}],0),[]);
  assert.deepEqual(fittingPlans(slot,[plan,{...plan,kind:'busy'}],0),[]);
  assert.deepEqual(fittingPlans(slot,[{...plan,estimated:null},{...plan,date:'2026-12-16'},{...plan,at:5}],0),[]);
});
