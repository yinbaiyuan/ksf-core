import test from 'node:test';import assert from 'node:assert/strict';
import {createSurfaceAssetCache,loadSurfaceModule,waitForSurfaceCleanup} from '../src/apps/surface-lifecycle.ts';
test('only a rejected entry gets a fresh import URL and concurrent cards share the retry',async()=>{
  const calls:string[]=[];
  const cache=createSurfaceAssetCache(url=>{
    calls.push(url);
    return {ready:calls.length<3?Promise.reject(Error('network')):Promise.resolve('entry')};
  });
  const load=(url:string)=>cache.get(url).ready;
  const first=load('/card.js');
  assert.equal(load('/card.js'),first);
  await assert.rejects(first,/network/);
  await assert.rejects(load('/card.js'),/network/);
  const retry=load('/card.js');
  assert.equal(load('/card.js'),retry);
  assert.equal(await retry,'entry');
  assert.equal(load('/card.js'),retry);
  await load('/other.js');
  assert.deepEqual(calls,['/card.js','/card.js?ksf_retry=1','/card.js?ksf_retry=2','/other.js']);
});

test('releasing a failed shared stylesheet cannot evict its replacement',async()=>{
  const url='/card.css';
  const styles=createSurfaceAssetCache(source=>({
    source,ready:source===url?Promise.reject(Error('timeout')):Promise.resolve()
  }));
  const stale=styles.get(url);
  await assert.rejects(stale.ready,/timeout/);
  const next=styles.get(url);
  assert.equal(next.source,'/card.css?ksf_retry=1');
  styles.release(url,stale);
  assert.equal(styles.get(url),next);
  styles.release(url,next);
  assert.notEqual(styles.get(url),next);
});

test('a card starts its import immediately but cannot mount before both resources resolve',async()=>{
  for(const first of ['style','module']){
    let styleReady!:()=>void, moduleReady!:(value:string)=>void;
    const styles=new Promise<void>(resolve=>{styleReady=resolve;});
    const entry=new Promise<string>(resolve=>{moduleReady=resolve;});
    let started=false, mounted=false;
    const loaded=loadSurfaceModule('card',styles,()=>{started=true;return entry;},()=>false)
      .then(value=>{mounted=true;return value;});
    assert.equal(started,true);
    if(first==='style')styleReady();else moduleReady('entry');
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(mounted,false);
    if(first==='style')moduleReady('entry');else styleReady();
    assert.equal(await loaded,'entry');
  }
});

test('card startup propagates either resource failure to the retry UI',async()=>{
  await assert.rejects(loadSurfaceModule('card',Promise.reject(Error('style')),async()=>1,()=>false),/style/);
  await assert.rejects(loadSurfaceModule('card',Promise.resolve(),async()=>{throw Error('entry');},()=>false),/entry/);
});

test('a window waits for CSS before import and skips import if it was closed',async()=>{
  for(const close of [false,true]){
    let finish!:()=>void;
    const styles=new Promise<void>(resolve=>{finish=resolve;});
    let imported=false, disposed=false;
    const loaded=loadSurfaceModule('window',styles,async()=>{imported=true;return 'entry';},()=>disposed);
    assert.equal(imported,false);
    disposed=close;
    finish();
    assert.equal(await loaded,close?undefined:'entry');
    assert.equal(imported,!close);
  }
});

test('replacement waits for async cleanup, and timeout never treats the old surface as disposed',async()=>{let finish!:()=>void;const old=new Promise<void>(resolve=>{finish=resolve;});let mounted=false;const replacement=waitForSurfaceCleanup(old,100).then(()=>{mounted=true;});await new Promise(resolve=>setTimeout(resolve,10));assert.equal(mounted,false);finish();await replacement;assert.equal(mounted,true);let settled=false;let resolve!:()=>void;const hung=new Promise<void>(r=>{resolve=()=>{settled=true;r();};});await assert.rejects(waitForSurfaceCleanup(hung,5),{code:'APP_CLEANUP_TIMEOUT'});assert.equal(settled,false);resolve();await waitForSurfaceCleanup(hung);});

import {replacementRelease} from '../src/apps/application-model.ts';
test('a new surface recovers a registry race only to an enabled release with its declared entry',()=>{const release={digest:'new',manifest:{schemaVersion:2,window:{entry:'frontend/index.js'},cards:[]}},snapshot={installed:[{id:'example.app',enabled:true,active:release}]} as any;assert.equal(replacementRelease(snapshot,'example.app','old','window'),release);assert.equal(replacementRelease(snapshot,'example.app','new','window'),undefined);assert.equal(replacementRelease(snapshot,'example.app','old','card','missing'),undefined);snapshot.installed[0].enabled=false;assert.equal(replacementRelease(snapshot,'example.app','old','window'),undefined);});
