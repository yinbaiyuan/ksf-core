import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fitBounds} from '../src/desktop-model.ts';
import {openingPlacement,windowPlacements} from '../src/desktop/window-placement.ts';

const normal={x:140,y:90,width:881,height:539};
const defaults={x:32,y:24,width:1180,height:740};
function store(){
  const values=new Map<string,string>();
  return ()=>({getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);}});
}

test('last closed size is scoped to the instance and app across reloads',()=>{
  const storage=store(),session=windowPlacements(storage);
  session.remember('one',{normal:defaults,appId:'tasks',mode:'normal'},.5);
  session.remember('one',{normal,appId:'tasks',mode:'normal'},.5);
  session.remember('one',{normal:defaults,appId:'project',mode:'max'},.5);
  const after=windowPlacements(storage);
  assert.deepEqual(after.read('one','tasks'),{normal,mode:'normal'});
  assert.deepEqual(after.read('one','project'),{normal:defaults,mode:'max'});
  assert.equal(after.read('two','tasks'),undefined);
  assert.equal(after.read('one','new'),undefined);
});

test('narrow workspaces project the saved size without replacing it or the restore size',()=>{
  const pos=openingPlacement({normal,mode:'max'},defaults,false,[],'tasks');
  assert.equal(pos.mode,'max');
  assert.deepEqual(fitBounds(pos.normal,{width:390,height:414}),{x:0,y:0,width:390,height:414});
  assert.deepEqual(fitBounds(pos.normal,{width:1366,height:824}),normal);
  assert.equal(fitBounds(pos.normal,{width:1366,height:824},{width:980,height:600}).width,980);
});

test('explicit window sizes survive deep links, first opens retain existing defaults and cascade',()=>{
  const others=[{mode:'normal' as const,appId:'other',minimized:false}];
  assert.equal(openingPlacement(undefined,defaults,true,[],'tasks').mode,'max');
  assert.equal(openingPlacement(undefined,defaults,false,others,'tasks').normal.x,56);
  const saved={normal,mode:'normal' as const};
  assert.deepEqual(openingPlacement(saved,defaults,true,others,'tasks').normal,normal);
  assert.equal(openingPlacement(saved,defaults,true,others,'tasks').mode,'normal');
  assert.equal(openingPlacement(saved,defaults,false,others,'other').normal.x,normal.x+24);
});

test('reopening a split pane preserves its side and uses any existing divider',()=>{
  const session=windowPlacements(store());
  session.remember('one',{normal,appId:'tasks',mode:'right'},.62);
  const saved=session.read('one','tasks');
  assert.deepEqual(openingPlacement(saved,defaults,false,[],'tasks'),{mode:'right',normal,ratio:.62});
  assert.equal(openingPlacement(saved,defaults,false,[{appId:'other',mode:'left',minimized:false}],'tasks').ratio,undefined);
});

test('unavailable storage uses memory and invalid records fall back safely',()=>{
  const session=windowPlacements(()=>{throw Error('denied')});
  session.remember('one',{normal,appId:'tasks',mode:'normal'},.5);
  assert.deepEqual(session.read('one','tasks'),{normal,mode:'normal'});
  for(const bad of ['{','null',JSON.stringify({normal,mode:'invalid'}),JSON.stringify({normal:{...normal,height:0},mode:'normal'})]){
    assert.equal(windowPlacements(()=>({getItem:()=>bad,setItem:()=>{}})).read('one','tasks'),undefined);
  }
});
