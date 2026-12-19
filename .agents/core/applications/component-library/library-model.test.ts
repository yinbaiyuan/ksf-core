import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {readLibraryRoute,hasLibraryFilters,emptyFilters} from './library-model.ts';
const groups=JSON.parse(readFileSync(new URL('../sdk/components/catalog.json',import.meta.url),'utf8')),items=groups.flatMap((g:any)=>g.items);
test('existing component and example links select the SDK entry and tab',()=>{const r=readLibraryRoute(new URLSearchParams('section=button&tab=api&example=button.wave'),items,groups);assert.equal(r.item?.id,'ACT-01');assert.equal(r.tab,'api');assert.equal(r.exampleId,'button.wave');assert(r.group?.items.some(i=>i.id==='ACT-01'));});
test('historical overview links discard old selected group/item',()=>{for(const section of ['design-compare','live-components']){const r=readLibraryRoute(new URLSearchParams({section,item:'ACT-01',group:'actions'}),items,groups);assert.equal(r.section,'catalog');assert.equal(r.item,undefined);assert.equal(r.group,undefined);assert(r.legacy);}});
test('candidate links remain readable without creating a supported SDK entry',()=>{const r=readLibraryRoute(new URLSearchParams('section=catalog&item=DSP-12&tab=unexpected'),items,groups);assert.equal(r.item?.name,'CodeBlock');assert.equal(r.item.available,undefined);assert.equal(r.tab,'preview');});
test('unknown routes return to the overview',()=>{const r=readLibraryRoute(new URLSearchParams('section=does-not-exist&group=bad&item=bad'),items,groups);assert.equal(r.section,'catalog');assert.equal(r.item,undefined);assert.equal(r.group,undefined);});
test('category overview links keep their stable group while component links select their own parent',()=>{const category=readLibraryRoute(new URLSearchParams('section=catalog&group=actions'),items,groups);assert.equal(category.group?.id,'actions');assert.equal(category.item,undefined);const detail=readLibraryRoute(new URLSearchParams('section=button&group=foundation'),items,groups);assert.equal(detail.item?.id,'ACT-01');assert.equal(detail.group?.id,'actions');});
test('shared filter state distinguishes reset/whitespace from each real condition',()=>{assert(!hasLibraryFilters(emptyFilters));assert(!hasLibraryFilters({...emptyFilters,query:'  '}));for(const f of [{query:'工具'},{library:'Kokonut UI' as const},{kind:'composition' as const},{availability:'planned' as const}])assert(hasLibraryFilters({...emptyFilters,...f}));assert.deepEqual(emptyFilters,{query:'',availability:'all',library:'',kind:''});});
test('all delivered component directory entries navigate to their own detail',()=>{for(const item of items.filter((i:any)=>i.available)){const route=readLibraryRoute(new URLSearchParams({section:item.available.section}),items,groups);assert.equal(route.item?.id,item.id,'directory entry '+item.id);}});

import {galleryColumns} from './library-model.ts';
test('compact previews fill their row before a full preview, preserving catalog order',()=>{
 const widths=[false,false,false,false,true,false,true,false,false];
 assert.deepEqual(galleryColumns(widths,3),[2,2,2,2,1,1,1,2,2]);
 assert.deepEqual(galleryColumns([false,false,false,true],2),[2,2,1,1]);
 assert.deepEqual(galleryColumns([],2),[]);
 for(const g of groups){
   const db=JSON.parse(readFileSync(new URL('../sdk/components/contracts.json',import.meta.url),'utf8'));
   const full=g.items.filter((i:any)=>i.available).map((i:any)=>db.find((c:any)=>c.id===i.id)?.showcase?.width==='full');
   for(const n of [2,3] as const){
     const columns=galleryColumns(full,n);
     assert.equal(columns.length,full.length);
     for(let i=0;i<full.length;i+=columns[i]){
       const size=columns[i];assert(size>0&&size<=n);
       assert.equal(columns.slice(i,i+size).length,size);
       for(let j=i;j<i+size;j++){assert.equal(columns[j],size);if(full[j])assert.equal(size,1);}
     }
   }
 }
});

import {exampleIndex} from './library-model.ts';
test('the preview and code index begin at the recommendation and reach every example exactly once',()=>{
 const db=JSON.parse(readFileSync(new URL('../sdk/components/contracts.json',import.meta.url),'utf8'));
 for(const contract of db) {
  const ids=contract.examples.map((item:{id:string})=>item.id);
  const ordered=exampleIndex(contract.examples,contract.showcase).flatMap(g=>g.entries.map(e=>e.id));
  assert.equal(ordered[0],contract.showcase?.recommended??ids[0],contract.id);
  assert.deepEqual(ordered.slice().sort(),ids.slice().sort(),contract.id);
  assert.equal(new Set(ordered).size,ids.length);
 }
});
test('unknown groups and repeated shortcuts preserve the remaining examples',()=>{
 const groups=exampleIndex([{id:'a',group:'实验'},{id:'b'},{id:'c'}],{recommended:'b',settings:['b','c','stale']});
 assert.deepEqual(groups.map(g=>[g.name,g.entries.map(e=>e.id)]),[['常用示例',['b','c']],['实验',['a']]]);
 assert.deepEqual(exampleIndex([]),[]);
});

import {gallerySections} from './gallery-sections.ts';
import {galleryCaptions} from './gallery-captions.ts';

test('curated chapters cover all delivered entries exactly once and use real example captions', () => {
  const db=JSON.parse(readFileSync(new URL('../sdk/components/contracts.json',import.meta.url),'utf8'));
  const seen = new Set<string>();
  for(const group of groups){
    const available=group.items.filter((item:any)=>item.available);
    const chapters=gallerySections(group.id,available);
    assert(!chapters.some(s=>s.title==='其他组件'),group.id);
    assert.equal(new Set(chapters.map(s=>s.title)).size,chapters.length);
    const ordered=chapters.flatMap(s=>s.rows.flat());
    assert.deepEqual(ordered.map(i=>i.id).sort(),available.map((i:any)=>i.id).sort());
    for(const item of ordered){
      const contract=db.find((c:any)=>c.id===item.id);
      const exampleId=contract.showcase?.recommended??contract.examples[0].id;
      assert(contract.examples.some((e:any)=>e.id===exampleId));
      assert(galleryCaptions[exampleId]?.length,exampleId);
      seen.add(exampleId);
    }
    const matching=ordered.filter((_,i)=>i%2);
    const filtered=gallerySections(group.id,matching);
    assert.deepEqual(filtered.flatMap(s=>s.rows.flat()),matching);
    assert(filtered.every(s=>s.rows.length&&s.rows.every(row=>row.length)));
  }
  assert.deepEqual([...seen].sort(),Object.keys(galleryCaptions).sort());
});

test('unlisted entries remain browsable and an empty filter leaves no jump targets',()=>{
  const entries=[{id:'OVR-99'},{id:'OVR-09'},{id:'OVR-01'}];
  const chapters=gallerySections('overlays',entries);
  assert.deepEqual(chapters.map(c=>c.rows.flat().map(i=>i.id)),[['OVR-01','OVR-09'],['OVR-99']]);
  assert.deepEqual(gallerySections('overlays',[]),[]);
  assert.deepEqual(gallerySections('new',entries)[0].rows,entries.map(item=>[item]));
});

import {searchComponentRecords,componentContracts} from '../sdk/src/component-catalog.js';
test('AI SDK search finds all nine controls by their shared group and common names',()=>{
 const ids=Array.from({length:9},(_,i)=>'AI-'+String(i+5).padStart(2,'0'));
 for(const query of ['AI SDK','aisdk','模型调用','CLI 调用','API 调用']){
   const found=searchComponentRecords(query).map(item=>item.id);
   for(const id of ids)assert.ok(found.includes(id),query+' '+id);
   if(query==='AI SDK')assert.deepEqual(found,ids);
 }
 assert.equal(searchComponentRecords('流式输出')[0].id,'AI-13');
});
test('AI shortcuts open the matching runnable example in preview',()=>{
 for(const [query,example] of [['一键生成','task.ai-one-click'],['多轮修改','task.ai-revise']]){
   const item=searchComponentRecords(query)[0];
   const route=readLibraryRoute(new URLSearchParams({section:item.available!.section,example}),items,groups);
   assert.equal(route.group?.id,'ai');
   assert.equal(route.tab,'preview');
   assert.ok(componentContracts.find(c=>c.id===route.item?.id)?.examples.some(e=>e.id===route.exampleId));
 }
});
