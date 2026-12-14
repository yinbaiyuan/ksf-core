import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {keyframes,resolveMotion} from '../src/desktop/icon-motion.ts';
import {summitObject} from '../src/desktop/summit-objects.ts';

const old=JSON.parse(readFileSync(new URL('../src/desktop/legacy-icon-motion.json',import.meta.url),'utf8'));
test('every previous workbench object has a bounded scene, including the two embedded stores',()=>{
  const slots=new Set();
  for(const [id,motion] of Object.entries(old)){
    const object=summitObject(id);
    assert.ok(object,id);slots.add(object.slot);
    assert.ok(resolveMotion(undefined,motion),id);
  }
  assert.equal(slots.size,19);
});
test('active release wins, explicit opt out and invalid motion fall back to static',()=>{
  const scene=old['com.ksf.knowledge'];
  const custom={version:1,duration:500,body:{frames:[{},{rotate:25}]}};
  assert.equal(resolveMotion(custom,scene),custom);
  assert.equal(resolveMotion(false,scene),undefined);
  assert.equal(resolveMotion({version:2},scene),undefined);
  assert.equal(resolveMotion(undefined),undefined);
});
test('icon transforms scale with the artwork, dash length normalized to one',()=>{
  const [a,b]=keyframes({frames:[{draw:0},{x:36,y:-18,draw:.75,rotate:90}]},true);
  assert.equal(a.strokeDashoffset,1);
  assert.equal(b.strokeDashoffset,.25);
  assert.equal(b.transform,'translate(25%,-12.5%) rotate(90deg) scale(1)');
  assert.equal(keyframes({frames:[{},{}]})[0].strokeDashoffset,undefined);
});
test('a glint enters and clears the path without moving a static drawing',()=>{
  const frames=keyframes({trail:.2,frames:[{draw:0},{draw:.5},{draw:1}]},true);
  assert.ok(Number(frames[0].strokeDashoffset)>.2);
  assert.ok(Number(frames[1].strokeDashoffset)<0);
  assert.ok(Number(frames[2].strokeDashoffset)<-1);
  assert.equal(frames[0].transform,undefined);
});
test('terminal covers its original cursor, advances once per letter and stays in the screen',()=>{
  const [backing,k,s,f,cursor]=old['com.ksf.terminal'].paths;
  assert.equal(backing.fill,'#16233d');
  assert.ok(backing.frames.every((p:{opacity?:number})=>(p.opacity??1)===1));
  const end=[0,2,4,6];
  for(const [i,n] of end.entries()){
    assert.deepEqual([k,s,f].map(path=>path.frames[n].opacity),[0,1,2].map(j=>Number(j<i)));
    const left=50+(cursor.frames[n].x??0);
    assert.ok(left>[44,63,83,101][i] && left+13<=118);
  }
});
