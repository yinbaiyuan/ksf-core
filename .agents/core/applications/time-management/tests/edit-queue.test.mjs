import test from 'node:test';import assert from 'node:assert/strict';import {serialQueue,changedFields} from '../ui/edit-queue.mjs';
test('queued edits execute sequentially; failures do not reject subsequent edits',async()=>{const q=serialQueue(),events=[];let release;const gate=new Promise(r=>release=r);const a=q(async()=>{events.push('a:start');await gate;events.push('a:end');throw Error('recoverable')});const b=q(async()=>{events.push('b');return 2;});await Promise.resolve();assert.deepEqual(events,['a:start']);release();await assert.rejects(a);assert.equal(await b,2);assert.deepEqual(events,['a:start','a:end','b']);});
test('field merging accepts unrelated changes and detects a real field conflict',()=>{assert.deepEqual(changedFields({name:'a'},{name:'b'},{name:'a',flagged:true}),[]);assert.deepEqual(changedFields({name:'a'},{name:'b'},{name:'c'}),['name']);assert.deepEqual(changedFields({name:'a'},{name:'b'},{name:'b'}),[]);});
test('unknown-result reconciliation targets only the request draft, never unrelated work',async()=>{const {requestDraftKeys}=await import('../ui/edit-queue.mjs');assert.deepEqual(requestDraftKeys('tasks.create',{}),['capture:inbox']);assert.deepEqual(requestDraftKeys('referenceLists.capture',{id:'list',itemId:'item'}),['reference-capture:list:item']);assert.deepEqual(requestDraftKeys('tasks.progress',{id:'t'}),['progress:t']);});
test('rapid confirmations use each prior receipt as their base and coalesce duplicate confirmation',async()=>{
 const {fieldCommitQueue}=await import('../ui/edit-queue.mjs');const writes=[];let release;const gate=new Promise(r=>release=r);
 const q=fieldCommitQueue('original',async(value,base)=>{writes.push({value,base});if(writes.length===1)await gate;return {value};});
 const first=q.submit('first'),second=q.submit('second'),blur=q.submit('second');await Promise.resolve();assert.deepEqual(writes,[{value:'first',base:'original'}]);release();await Promise.all([first,second,blur]);assert.deepEqual(writes,[{value:'first',base:'original'},{value:'second',base:'first'}]);
});
test('a failed receipt blocks dependent confirmations until an explicit retry',async()=>{
 const {fieldCommitQueue}=await import('../ui/edit-queue.mjs');let fail=true,writes=[];const q=fieldCommitQueue('original',async(value,base)=>{writes.push({value,base});if(fail)throw Error('unknown outcome');return {value};});
 const first=q.submit('first'),second=q.submit('second');await assert.rejects(first,/unknown/);await assert.rejects(second,/unknown/);assert.equal(writes.length,1);fail=false;await q.submit('second',{retry:true});assert.deepEqual(writes[1],{value:'second',base:'original'});
});
test('receipt preserves typing made while saving and advances its base for the next save',async()=>{
 const {mergeConfirmedDraft}=await import('../ui/edit-queue.mjs');assert.equal(mergeConfirmedDraft({value:{note:'submitted'}},{note:'submitted'},{note:'submitted'},'v2'),null);
 assert.deepEqual(mergeConfirmedDraft({value:{note:'newer text'}},{note:'submitted'},{note:'submitted'},'v2'),{base:{note:'submitted'},value:{note:'newer text'},version:'v2',conflicts:[]});
 assert.deepEqual(mergeConfirmedDraft({value:{text:'another thought',minutes:'20'}},{text:'first thought',minutes:'20'},{text:'',minutes:''},'v2').value,{text:'another thought',minutes:''});
});
test('unknown flag receipt never captures an unsubmitted note or title draft',async()=>{
 const {requestDraftSnapshots}=await import('../ui/edit-queue.mjs');const note={base:{note:''},value:{note:'do not lose this'}},title={base:{value:'old'},value:{value:'new'}};
 assert.deepEqual(requestDraftSnapshots('tasks.update',{id:'t',patch:{flagged:true}},{},{'note:t':note,'instant:tasks:t:name':title}),{});
});
test('unknown receipt snapshots the submitted value, not newer typing at execution time',async()=>{
 const {requestDraftSnapshots}=await import('../ui/edit-queue.mjs');const snapshots=requestDraftSnapshots('tasks.update',{id:'t',patch:{name:'submitted'}},{},{'instant:tasks:t:name':{value:{value:'typed meanwhile'}}});assert.deepEqual(snapshots['instant:tasks:t:name'].value,{value:'submitted'});
 const group=requestDraftSnapshots('tasks.schedule',{id:'t'},{draftKey:'schedule:t',draftValue:{planDate:'2026-11-28'}},{'schedule:t':{value:{planDate:'2026-12-05'}},'note:t':{value:{note:'keep'}}});assert.deepEqual(Object.keys(group),['schedule:t']);assert.equal(group['schedule:t'].value.planDate,'2026-11-28');
});
test('shared recovery storage keeps another window draft and accepts disjoint edits',async()=>{
 const {mergeWorkspaceSession}=await import('../ui/edit-queue.mjs');const base={drafts:{},unknown:null,ui:{page:'today'}},local={...base,ui:{page:'tasks'}},remote={...base,drafts:{timetable:{value:{name:'personal draft'}}}};
 const merged=mergeWorkspaceSession(base,local,remote);assert.deepEqual(merged.drafts,remote.drafts);assert.equal(merged.ui.page,'tasks');
 const later=mergeWorkspaceSession(base,{...local,drafts:{'note:t':{value:{note:'local text'}}}},merged);assert.deepEqual(Object.keys(later.drafts).sort(),['note:t','timetable']);
 assert.throws(()=>mergeWorkspaceSession({drafts:{x:{value:'base'}}},{drafts:{x:{value:'local'}}},{drafts:{x:{value:'remote'}}}),/同一份草稿/);
});
test('durable session queues rapid A AB ABC while the first receipt is delayed',async()=>{
 const {workspaceSessionWriter}=await import('../ui/edit-queue.mjs');let release;const gate=new Promise(r=>release=r),writes=[];let stored={drafts:{},unknown:null},etag=0;
 const writer=workspaceSessionWriter(stored,etag,{read:async()=>({value:stored,etag}),write:async(value,ifMatch)=>{assert.equal(ifMatch,etag);writes.push(value);if(writes.length===1)await gate;stored=value;return {etag:++etag};}});
 const value=text=>({drafts:{note:{value:{note:text}}},unknown:null});
 const a=writer.enqueue(value('A')),ab=writer.enqueue(value('AB')),abc=writer.enqueue(value('ABC'));await Promise.resolve();assert.equal(writes.length,1);assert.equal(writer.pending(),3);release();await Promise.all([a,ab,abc]);assert.equal(stored.drafts.note.value.note,'ABC');assert.equal(writer.pending(),0);assert.equal(etag,3);
});
test('durable queue preserves a disjoint remote draft while later local snapshots are pending',async()=>{
 const {workspaceSessionWriter}=await import('../ui/edit-queue.mjs');const base={drafts:{},unknown:null};let stored={drafts:{timetable:{value:'remote'}},unknown:null},etag=1;const writes=[];
 const writer=workspaceSessionWriter(base,0,{read:async()=>({value:stored,etag}),write:async(value,ifMatch)=>{if(ifMatch!==etag)throw Error('CAS');stored=value;writes.push(value);return {etag:++etag};}});
 await Promise.all(['A','AB','ABC'].map(text=>writer.enqueue({drafts:{note:{value:text}},unknown:null})));assert.equal(stored.drafts.note.value,'ABC');assert.equal(stored.drafts.timetable.value,'remote');assert.equal(writes.length,3);
});
test('durable queue refuses a real same-draft remote conflict without losing the remote value',async()=>{
 const {workspaceSessionWriter}=await import('../ui/edit-queue.mjs');const base={drafts:{note:{value:'base'}}};let stored={drafts:{note:{value:'remote'}}},writes=0;
 const writer=workspaceSessionWriter(base,0,{read:async()=>({value:stored,etag:1}),write:async()=>{writes++;throw Error('CAS');}});
 await assert.rejects(writer.enqueue({drafts:{note:{value:'local'}}}),/同一份草稿/);assert.equal(stored.drafts.note.value,'remote');assert.equal(writes,1);assert.equal(writer.pending(),0);
});
test('a temporary durable failure does not advance the acknowledged local baseline',async()=>{
 const {workspaceSessionWriter}=await import('../ui/edit-queue.mjs');const base={drafts:{},unknown:null};let stored=base,etag=0,fail=true;
 const writer=workspaceSessionWriter(base,etag,{read:async()=>({value:stored,etag}),write:async(value,ifMatch)=>{assert.equal(ifMatch,etag);if(fail){fail=false;throw Error('temporary disk failure');}stored=value;return {etag:++etag};}});
 const value=text=>({drafts:{note:{value:text}},unknown:null});await assert.rejects(writer.enqueue(value('A')),/temporary/);await Promise.all([writer.enqueue(value('AB')),writer.enqueue(value('ABC'))]);assert.equal(stored.drafts.note.value,'ABC');assert.equal(writer.pending(),0);
});
