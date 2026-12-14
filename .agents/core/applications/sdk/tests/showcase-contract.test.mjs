import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalogItems,componentContracts,readComponentRecord} from '../src/component-catalog.js';

test('every available component presents the same runnable scenarios to the gallery and read API',()=>{
 const sections=readFileSync(new URL('../src/component-catalog.d.ts',import.meta.url),'utf8').split('export interface CatalogItem')[0];
 for(const item of catalogItems){
  const record=readComponentRecord(item.id);
  if(!item.available){assert.equal(record.contract,null);assert.equal(record.examples.length,0);continue;}
  assert.ok(sections.includes("'"+item.available.section+"'"),item.available.section);
  const contract=componentContracts.find(c=>c.id===item.id);
  assert.equal(record.contract,contract);
  const {recommended,width,settings=[]}=contract.showcase;
  assert.ok(['compact','full'].includes(width));
  const ids=new Set(record.examples.map(e=>e.id));
  for(const id of [recommended,...settings])assert.ok(ids.has(id),id);
  for(const e of record.examples){
   assert.ok(['基础用法','样式与状态','进阶交互','组合场景'].includes(e.group),e.id);
   assert.equal(typeof e.effects,'string',e.id);
   assert.doesNotMatch(e.effects,/独立可操作示例/);
  }
 }
});
test('wide and compact scenes and opt-in controls share the released contract',()=>{
 const read=name=>readComponentRecord(name).contract;
 assert.equal(read('Calendar').showcase.recommended,'calendar.refraction');
 assert.ok(read('Calendar').examples.some(x=>x.id==='calendar.mini'));
 assert.equal(read('Table').showcase.width,'full');
 assert.equal(new Set(read('Table').examples.map(x=>x.group)).size,4);
 for(const [name,prop] of [['TimePicker','carryMinutes'],['Drawer','dragToClose'],['SidePanel','dragToClose']]){
   assert.equal(read(name).releasedApi.find(x=>x.name===prop)?.defaultValue,'false');
 }
});
