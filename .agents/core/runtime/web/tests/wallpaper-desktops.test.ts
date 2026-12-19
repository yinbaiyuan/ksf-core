import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reconcileWallpapers,type Choices} from '../src/components/wallpaper-store.ts';

test('the old browser background migrates to every existing desktop without overwriting newer choices',()=>{
 for(const legacy of ['folio','ai-saved',new Blob(['photo'])]){
  const before:Choices=new Map([['a','lotus']]);
  const after=reconcileWallpapers(before,legacy,['a','b','c']);
  assert.equal(after.get('a'),'lotus');
  assert.equal(after.get('b'),legacy);
  assert.equal(after.get('c'),legacy);
  after.set('b','ridge');
  assert.equal(after.get('c'),legacy);
  assert.equal(before.size,1);
 }
});

test('desktop identity survives reordering and new desktops start with the default',()=>{
 const photo=new Blob(['photo']);
 const choices:Choices=new Map<string,string|Blob>([['a',photo],['b','ai-saved']]);
 const next=reconcileWallpapers(choices,undefined,['b','c','a']);
 assert.equal(next.get('a'),photo);
 assert.equal(next.get('b'),'ai-saved');
 assert.equal(next.has('c'),false);
});

test('removing a desktop releases only its own selection',()=>{
 const choices:Choices=new Map([['a','ai-saved'],['b','ai-saved'],['c','folio']]);
 assert.deepEqual([...reconcileWallpapers(choices,undefined,['b','c'])],[['b','ai-saved'],['c','folio']]);
});
