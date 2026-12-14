import test from 'node:test';
import assert from 'node:assert/strict';
import {closeGuards} from '../src/apps/app-services.ts';

test('React registers legacy close checks only while a window actually owns one', async()=>{
  const registered=new Set<()=>Promise<boolean>>();
  const register=(guard:()=>Promise<boolean>)=>{registered.add(guard);return ()=>{registered.delete(guard);};};
  const stop=closeGuards.bind('library',register);
  try {
    assert.equal(registered.size,0);
    closeGuards.set('another',async()=>false);
    assert.equal(registered.size,0);
    closeGuards.set('library',async()=>false);
    assert.equal(await [...registered][0](),false);
    closeGuards.set('library',async()=>true);
    assert.equal(registered.size,1);
    assert.equal(await [...registered][0](),true);
    closeGuards.delete('library');
    assert.equal(registered.size,0);
    closeGuards.set('library',async()=>false);
    stop();
    assert.equal(registered.size,0);
    const remount=closeGuards.bind('library',register);
    assert.equal(registered.size,1);
    closeGuards.clear();
    assert.equal(registered.size,0);
    remount();
  } finally {stop();closeGuards.clear();}
});
