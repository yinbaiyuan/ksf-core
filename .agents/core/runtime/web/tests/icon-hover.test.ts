import {test} from 'node:test';
import assert from 'node:assert/strict';
import {iconAim,stepIcon} from '../src/desktop/icon-hover.ts';

test('desktop faces track the point of entry without pulling the hit box',()=>{
  assert.deepEqual(iconAim(0,0,48,false),{lift:1,x:0,y:0});
  assert.deepEqual(iconAim(24,-24,48,false),{lift:1,x:1,y:-1});
});

test('dock crest transfers continuously across a gap and stops after one neighbour',()=>{
  for(const size of [28,38,64]){
    const pitch=size+10;
    const rise=(x:number)=>iconAim(x,0,size,true).lift;
    assert.equal(rise(0),1);
    assert.ok(rise(pitch/2)>.5);
    assert.equal(rise(-pitch/2),rise(pitch/2));
    assert.ok(rise(pitch)>0&&rise(pitch)<.25);
    assert.equal(rise(2*pitch),0);
  }
});

test('motion carries velocity through a reversal and settles exactly at rest',()=>{
  for(const hz of [30,60,120]){
    const rest={lift:0,x:0,y:0};
    const p={value:{...rest},velocity:{...rest},target:iconAim(16,8,48,false)};
    for(let i=0;i<Math.round(.05*hz);i++)stepIcon(p,1/hz);
    const lift=p.value.lift;
    assert.ok(lift>0&&lift<1);
    p.target=rest;
    stepIcon(p,1/240);
    assert.ok(p.value.lift>lift);
    for(let i=0;i<hz/2;i++)stepIcon(p,1/hz);
    assert.equal(stepIcon(p,1/hz),false);
    assert.deepEqual(p.value,rest);
    assert.deepEqual(p.velocity,rest);
  }
});
