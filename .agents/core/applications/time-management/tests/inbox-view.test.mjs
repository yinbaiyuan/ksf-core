import test from 'node:test';
import assert from 'node:assert/strict';
import {restoreNavigation} from '../ui/navigation-restore.mjs';
import {inboxRows,normalizeInboxView} from '../ui/inbox-view.mjs';

test('saved aggregate view survives naming changes without losing draft or unknown operation',()=>{
 const drafts={'capture:inbox':{value:{name:'尚未保存的收集'}}},unknown={input:{operationId:'original-save'}},value={date:'2026-11-29',drafts,unknown,ui:{page:'tasks',taskScope:'inbox',inboxView:'all',selectedTask:'selected',scrollPositions:{tasks:420}}};
 const restored=restoreNavigation(value);
 assert.equal(restored.ui.inboxView,'all');assert.equal(restored.ui.selectedTask,'selected');assert.strictEqual(restored.drafts,drafts);assert.strictEqual(restored.unknown,unknown);assert.deepEqual(restored.ui.scrollPositions,value.ui.scrollPositions);assert.equal(value.ui.inboxView,'all');
});

test('saved incomplete category and perspective location survive reopen alongside older navigation',()=>{
 const source={ui:{page:'tasks',taskScope:'inbox',inboxView:'incomplete',perspectiveLocations:{tasks:{page:'tasks',taskScope:'unarranged',inboxView:'incomplete',selectedTask:'old-item'},projects:{page:'projects',projectsId:'project'}}}};
 const out=restoreNavigation(source);assert.equal(out.ui.inboxView,'incomplete');assert.equal(out.ui.perspectiveLocations.tasks.inboxView,'incomplete');assert.equal(out.ui.perspectiveLocations.tasks.taskScope,'inbox');assert.equal(out.ui.perspectiveLocations.tasks.selectedTask,'old-item');assert.deepEqual(out.ui.perspectiveLocations.projects,source.ui.perspectiveLocations.projects);
 const items=[{id:'new',organization:{collected:true}},{id:'partial',organization:{collected:false}}];assert.deepEqual(inboxRows(items,'collected').map(t=>t.id),['new']);assert.deepEqual(inboxRows(items,'incomplete').map(t=>t.id),['partial']);assert.equal(normalizeInboxView(undefined),'all');
});

test('aggregate pending view is precisely the disjoint union of the two pending categories',()=>{
 const pending=[{id:'new',organization:{collected:true}},{id:'partial',organization:{collected:false}}];
 const all=inboxRows(pending,'all'),collected=inboxRows(pending,'collected'),incomplete=inboxRows(pending,'incomplete');
 assert.equal(all.length,collected.length+incomplete.length);assert.deepEqual(all.map(t=>t.id),[...collected,...incomplete].map(t=>t.id));assert.equal(new Set(all.map(t=>t.id)).size,all.length);assert.equal(normalizeInboxView('old-unknown-view'),'all');
});
