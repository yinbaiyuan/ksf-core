import {test} from 'node:test';
import assert from 'node:assert/strict';
import {availableLayouts,cellBounds,nextVacancy,savedCell,snapLayouts} from '../src/desktop/snap-layout.ts';
import {frameBounds} from '../src/desktop/workspace-model.ts';
import {inflate,rect} from '../src/desktop/work-records.ts';

test('all snap layouts cover the usable area with a 6px gutter and never overlap',()=>{
  for(const area of [{width:1441,height:803},{width:972,height:486},{width:349,height:600},{width:728,height:344}]){
    for(const layout of availableLayouts(area)){
      const boxes=layout.slots.map((_,index)=>cellBounds({layout,index},area));
      for(const [index,b] of boxes.entries()){
        assert(b.width>=320&&b.height>=240);
        assert(b.x>=0&&b.y>=0&&b.x+b.width<=area.width&&b.y+b.height<=area.height);
        for(const r of boxes.slice(index+1))assert(b.x+b.width+6<=r.x||r.x+r.width+6<=b.x||
          b.y+b.height+6<=r.y||r.y+r.height+6<=b.y);
      }
      assert.equal(boxes.reduce((sum,b)=>sum+(b.width+6)*(b.height+6),0),(area.width+6)*(area.height+6));
    }
  }
});

test('snap layouts adapt to narrow, shallow and tiny desktops',()=>{
  assert.equal(availableLayouts({width:1440,height:802}).length,8);
  assert.deepEqual(availableLayouts({width:640,height:780}).map(l=>l.id),['rows']);
  assert.deepEqual(availableLayouts({width:880,height:420}).map(l=>l.id),['halves']);
  assert.deepEqual(availableLayouts({width:400,height:300}),[]);
});

test('saved cells keep their bounds after restore and after resizing, even below the free-floating minimum',()=>{
  const area={width:1441,height:803},small={width:1234,height:697};
  for(const layout of snapLayouts)for(let index=0;index<layout.slots.length;index++){
    const target={layout,index},b=cellBounds(target,area);
    const bounds=inflate(rect(b,area),area);
    const found=savedCell(bounds,area);
    assert(found);
    assert.deepEqual(cellBounds(found,small),cellBounds(target,small));
    assert.deepEqual(frameBounds({mode:'normal',bounds},area,.5,{width:900,height:700}),b);
  }
  const bounds={x:14,y:18,width:350,height:314};
  assert.equal(savedCell(bounds,area),undefined);
  assert.equal(frameBounds({mode:'normal',bounds},area,.5,{width:580,height:400}).width,580);
});

test('fill skips assigned slots, wraps to an earlier empty cell, and ends when full',()=>{
  assert.equal(nextVacancy(['a',null,'b',null],2),3);
  assert.equal(nextVacancy(['a',null,'b','c'],3),1);
  assert.equal(nextVacancy(['a','d','b','c'],1),-1);
});
