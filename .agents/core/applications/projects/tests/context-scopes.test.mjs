import test from 'node:test';
import assert from 'node:assert/strict';
import {objectLabel,projectCardHierarchy} from '../hierarchy-model.js';
import {contextOwners,contextScopes,contextPanels,contextScopeForPath,isManagedSource,contextObjectReference,retainContextSubject} from '../context-scopes.js';

function fixture(){
  const doc=(kind,id,path,metadata={})=>({path,metadata:{kind,id,name:id,...metadata}});
  const ref=doc=>({id:doc.metadata.id,path:doc.path});
  const p=doc('project','p','项目/示例/project.md',{parent_project:{id:'parent',path:'项目/总项目/project.md'}});
  const m=doc('milestone','m','项目/示例/M1/milestone.md',{project:ref(p)});
  const t=doc('task','t','项目/示例/M1/T1/task.md',{task_code:'T01',project:ref(p),milestone:ref(m)});
  const sibling=doc('task','t2','项目/示例/M1/T2/task.md',{project:ref(p),milestone:ref(m)});
  p.metadata.milestones=[ref(m)];m.metadata.tasks=[ref(t),ref(sibling)];
  return {p,m,t,sibling,record:{project:p,documents:[p,m,t,sibling]}};
}

test('tree, breadcrumbs and context retain M0/T0 and double digits with identical names',()=>{
  const {p,record}=fixture();
  const ref=d=>({id:d.metadata.id,path:d.path});
  record.documents=[p]; p.metadata.milestones=[];
  const codes=[0,1,2,9,10,11];
  for(const n of codes){
    const base='项目/示例/M'+n+'-交付';
    const m={path:base+'/milestone.md',metadata:{kind:'milestone',name:'交付',id:'m'+n,project:ref(p),tasks:[]}};
    p.metadata.milestones.push(ref(m));record.documents.unshift(m);
    for(const j of codes){
      const t={path:base+'/T'+j+'-核对/task.md',metadata:{kind:'task',name:'核对',id:n+'-'+j,project:ref(p),milestone:ref(m),task_code:'T'+j,numbering_mode:'sequential'}};
      m.metadata.tasks.push(ref(t));record.documents.unshift(t);
    }
  }
  const {branches}=projectCardHierarchy(record);
  assert.deepEqual(branches.map(b=>objectLabel(b.milestone)),codes.map(n=>'M'+n+' · 交付'));
  for(const {milestone,tasks} of branches){
    assert.deepEqual(tasks.map(objectLabel),codes.map(n=>'T'+n+' · 核对'));
    for(const t of tasks){
      assert.equal(contextObjectReference(record,ref(t)),t);
      assert.deepEqual(contextPanels(record,t).map(panel=>panel.name),[p,milestone,t].map(objectLabel));
    }
  }
});

test('context inherits only the registered current object and its milestone/project ancestors',()=>{
  const {p,m,t,record}=fixture();
  assert.deepEqual(contextOwners(record,p),[p]);
  assert.deepEqual(contextOwners(record,m),[m,p]);
  assert.deepEqual(contextOwners(record,t),[t,m,p]);
  assert.deepEqual(contextScopes(record,t).map(s=>s.label),['项目 · p','里程碑 · M1 · m','任务 · T01 · t']);
  assert.deepEqual(contextScopes(record,m).map(s=>s.label),['项目 · p','里程碑 · M1 · m']);
  assert.deepEqual(contextScopes(record,t).filter(s=>s.current).map(s=>s.objectPath),[t.path]);
});

test('old object paths reopen the indexed owner, never an unrelated document or fixed evidence',()=>{
  const {p,m,t,sibling,record}=fixture();
  const milestone='项目/示例/M02-交付',task=milestone+'/T01-核对',path=task+'/00task.md';
  const moves=[{id:m.metadata.id,from:milestone,to:'项目/示例/M1'},
    {id:t.metadata.id,from:task,to:'项目/示例/M1/T1'},{id:t.metadata.id,from:path,to:t.path}];
  p.metadata.task_numbering_history=[{moves}];
  assert.equal(contextObjectReference(record,{path:milestone+'/milestone.md'}),m);
  assert.equal(contextObjectReference(record,{path}),t);
  for(const ref of [{path,digest:'fixed'},{path:task+'/00索引.md'},{path:'项目/其他/M02-交付/milestone.md'}]){
    assert.equal(contextObjectReference(record,ref),undefined);
  }
  moves.push({id:sibling.metadata.id,from:task,to:sibling.path});
  assert.equal(contextObjectReference(record,{path}),undefined);
  moves.pop();
  m.metadata.tasks=[];
  assert.equal(contextObjectReference(record,{path}),undefined);
});

test('missing or mismatched ownership does not infer an ancestor from directory nesting',()=>{
  for(const change of [f=>f.t.metadata.milestone.id='other',f=>f.t.metadata.project.path='项目/其他/project.md',f=>f.m.metadata.tasks=[],f=>f.p.metadata.milestones=[]]){
    const f=fixture();change(f);assert.deepEqual(contextOwners(f.record,f.t),[f.t]);
  }
});

test('operations resolve to the deepest displayed scope, keeping identical filenames separate',()=>{
  const {record,t}=fixture(),scopes=contextScopes(record,t);
  for(const [path,owner] of [['项目/示例/说明.md','项目/示例/project.md'],['项目/示例/M1/说明.md','项目/示例/M1/milestone.md'],['项目/示例/M1/T1/说明.md',t.path],['项目/示例/M1/T1/资料/说明.md',t.path]])
    assert.equal(contextScopeForPath(scopes,path).objectPath,owner);
  assert.equal(contextScopeForPath(scopes,'项目/示例/M1').objectPath,'项目/示例/M1/milestone.md');
  assert.equal(contextScopeForPath(scopes,'项目/示例2/说明.md'),undefined);
  assert.equal(contextScopeForPath(scopes,'项目/其他/说明.md'),undefined);
});

test('visible context panels expose each registered level and its own inspiration without mutating records',()=>{
  const {p,m,t,record}=fixture(),before=structuredClone(record),panels=contextPanels(record,t);
  assert.deepEqual(panels.map(x=>[x.owner,x.kind,x.current]),[[p,'项目',false],[m,'里程碑',false],[t,'任务',true]]);
  assert.deepEqual(panels.map(x=>x.notePath),['项目/示例/灵感闪现.md','项目/示例/M1/灵感闪现.md','项目/示例/M1/T1/灵感闪现.md']);
  assert.deepEqual(contextPanels(record,m).map(x=>x.objectPath),[p.path,m.path]);
  assert.deepEqual(contextPanels(record,p).map(x=>x.objectPath),[p.path]);
  assert.deepEqual(record,before);
});

test('reading a registered owner retains the deeper context and all its file scopes',()=>{
  const {p,m,t,record}=fixture(),before=structuredClone(record);
  for(const selected of [t,m,p]){
    const context=retainContextSubject(record,t.path,selected);
    assert.equal(context,t);
    assert.deepEqual(contextPanels(record,context).map(level=>level.objectPath),[p.path,m.path,t.path]);
  }
  assert.equal(retainContextSubject(record,m.path,p),m);
  assert.deepEqual(record,before);
});

test('selecting another branch replaces the retained context rather than showing unrelated children',()=>{
  const {p,m,t,sibling,record}=fixture();
  assert.equal(retainContextSubject(record,t.path,sibling),sibling);
  const other={path:'项目/示例/M2/milestone.md',metadata:{kind:'milestone',id:'m2',project:{path:p.path,id:p.metadata.id},tasks:[]}};
  p.metadata.milestones.push({path:other.path,id:other.metadata.id});record.documents.push(other);
  assert.equal(retainContextSubject(record,t.path,other),other);
  assert.equal(retainContextSubject(record,p.path,t),t);
  assert.equal(retainContextSubject(record,'项目/示例/已移除/task.md',m),m);
});

test('retained context follows current registered identities after external ownership changes',()=>{
  for(const change of [f=>f.m.metadata.tasks=[],f=>f.t.metadata.project.id='other',f=>f.p.metadata.id='replaced']){
    const f=fixture();change(f);
    assert.equal(retainContextSubject(f.record,f.t.path,f.p),f.p);
  }
});

test('context panels never expose a note from an unregistered ancestor',()=>{
  const {t,record}=fixture();t.metadata.milestone.id='wrong';
  assert.deepEqual(contextPanels(record,t).map(x=>x.notePath),['项目/示例/M1/T1/灵感闪现.md']);
});

test('registered source identity keeps managed records out of the ordinary file editor',()=>{
  const {p,m,t,record}=fixture();
  for(const doc of [p,m,t])assert.equal(isManagedSource(record,doc.path),true);
  for(const path of ['项目/示例/资料/task.md','项目/示例/M1/T1/说明.md','项目/其他/project.md'])assert.equal(isManagedSource(record,path),false);
});

test('only current project object references use object navigation; fixed evidence keeps its identity',()=>{
  const {p,m,t,record}=fixture(),before=structuredClone(record);
  for(const doc of [p,m,t]){
    assert.equal(contextObjectReference(record,{path:doc.path}),doc);
    assert.equal(contextObjectReference(record,{path:doc.path,digest:'fixed-version'}),undefined);
  }
  const review={path:'项目/示例/M1/复盘.md',metadata:{kind:'review',id:'review'}};
  const foreign={path:'项目/别处/task.md',metadata:{kind:'task',id:'foreign',project:{id:'other',path:'项目/别处/project.md'}}};
  for(const reference of [{path:'项目/示例/资料/task.md'},{path:review.path},{path:foreign.path},{url:'https://example.invalid/result'},null])
    assert.equal(contextObjectReference({...record,documents:[...record.documents,review,foreign]},reference),undefined);
  assert.deepEqual(record,before);
});

import {createContextChangesReader} from '../context-changes.js';

test('a file mutation waits for an older poll and then reads the committed paths',async()=>{
 let finish,calls=0;
 const scopes=[{objectPath:'p/task.md',root:'p'}];
 const reader=createContextChangesReader({project:{name:'p'},sdk:{call:async()=>{calls++;if(calls===1)return new Promise(resolve=>finish=()=>resolve({scopes:[{root:'p',entries:[{path:'p/before.md'}],revision:'before'}]}));return {scopes:[{root:'p',entries:[{path:'p/after.md'}],revision:'after'}]};}}});
 const old=reader.read(scopes),latest=reader.afterChange(scopes);finish();await old;
 assert.equal((await latest)[0].result.entries[0].path,'p/after.md');assert.equal(calls,2);reader.dispose();
});

const scopes=[{objectPath:'task.md',root:'task'},{objectPath:'milestone.md',root:'milestone'},{objectPath:'project.md',root:'project'}];
const result=(scope,revision='r1')=>({objectPath:scope.objectPath,root:scope.root,writable:true,revision,entries:[{path:scope.root+'/note.md',kind:'file'}]});
test('one batched read supplies all scopes and restores their entries across navigation',async()=>{
  let calls=0,finish;const revisions=[];
  const sdk={call:async(method,input)=>{calls++;assert.equal(method,'context-files');assert.equal(input.objects.length,3);await new Promise(resolve=>finish=resolve);return {scopes:scopes.map(scope=>result(scope)),governanceRevision:{etag:'g2',projectId:'p'}};}};
  const reader=createContextChangesReader({sdk,project:{name:'p',scope:'current'},reviewSession:'window',getRecord:()=>({etag:'g1'}),onRevision:value=>revisions.push(value)});
  const a=reader.read(scopes),b=reader.read(scopes);assert.equal(calls,1);finish();
  const [first,second]=await Promise.all([a,b]);assert.equal(first.length,3);assert.deepEqual(first,second);
  const newScopes=scopes.map(scope=>({...scope}));assert.deepEqual(reader.peek(newScopes).map(x=>x.result.entries),first.map(x=>x.result.entries));
  assert.equal(revisions[0].baseline,'g1');assert.equal(revisions[0].etag,'g2');reader.dispose();
});
test('an unchanged revision does not resend entries; force still refreshes them',async()=>{
  let calls=0;
  const sdk={call:async(_method,input)=>{calls++;return {scopes:input.objects.map((object,i)=>object.revision?{...result(scopes[i]),entries:undefined}:result(scopes[i])),governanceRevision:{etag:'g'}};}};
  const reader=createContextChangesReader({sdk,project:{},reviewSession:'window'}),current=scopes.map(scope=>({...scope}));
  for(const {scope,result}of await reader.read(current))scope.revision=result.revision;
  // Servers omit this property rather than explicitly clearing the cached tree.
  sdk.call=async(_method,input)=>({scopes:input.objects.map((object,i)=>{const {entries,...value}=result(scopes[i]);return object.revision?value:result(scopes[i]);})});
  assert((await reader.read(current)).every(x=>x.result.entries===undefined));
  assert((await reader.read(current,true)).every(x=>x.result.entries.length===1));reader.dispose();
});
test('old Core falls back to single-scope calls and a bounded freshness read',async()=>{
  const methods=[];const sdk={call:async(method,input)=>{methods.push(method);if(method==='governance.read')return {etag:'g',project:{metadata:{id:'p'}}};return result(scopes.find(scope=>scope.objectPath===input.objectPath));}};
  const reader=createContextChangesReader({sdk,project:{},reviewSession:'window'});
  assert.equal((await reader.read(scopes)).length,3);assert.equal(methods.filter(x=>x==='context-files').length,3);
  await reader.read(scopes);assert.equal(methods.filter(x=>x==='governance.read').length,1);reader.dispose();
});
test('failed reads keep the prior tree and late responses cannot notify a disposed window',async()=>{
  let fail=false,resolve;const revisions=[];
  const sdk={call:async()=>{if(fail)throw Error('offline');return {scopes:scopes.map(scope=>result(scope)),governanceRevision:{etag:'g'}};}};
  const reader=createContextChangesReader({sdk,project:{},onRevision:value=>revisions.push(value)});
  await reader.read(scopes);fail=true;await assert.rejects(reader.read(scopes),/offline/);assert(reader.peek(scopes));
  fail=false;sdk.call=()=>new Promise(done=>resolve=done);const pending=reader.read(scopes),count=revisions.length;reader.dispose();resolve({scopes:scopes.map(scope=>result(scope)),governanceRevision:{etag:'later'}});await pending;assert.equal(revisions.length,count);
});

test('a late prior-object scan cannot replace newer ancestor state or its freshness signal',async()=>{
  const finish=[],revisions=[];
  const sdk={call:(_method,input)=>new Promise(resolve=>finish.push({resolve,input}))};
  const reader=createContextChangesReader({sdk,project:{},onRevision:value=>revisions.push(value)});
  const old=reader.read(scopes),current=reader.read(scopes.slice(1));
  finish[1].resolve({scopes:scopes.slice(1).map(scope=>result(scope,'new')),governanceRevision:{etag:'new'}});await current;
  finish[0].resolve({scopes:scopes.map(scope=>result(scope,'old')),governanceRevision:{etag:'old'}});await old;
  assert.equal(reader.peek(scopes.slice(1))[0].result.revision,'new');assert.deepEqual(revisions.map(value=>value.etag),['new']);reader.dispose();
});

test('initial scopes become available independently; a stalled parent times out without blocking the task or accepting late data',async()=>{
 let finishParent,slow=true;const received=[];
 const sdk={call:async(method,input)=>{
  if(method==='governance.read')return {etag:'g',project:{metadata:{id:'p'}}};
  const scope=scopes.find(scope=>scope.objectPath===input.objectPath);
  if(slow&&scope===scopes[2])return new Promise(resolve=>finishParent=()=>resolve(result(scope,'late')));
  return result(scope,'current');
 }};
 const reader=createContextChangesReader({sdk,project:{},requestTimeout:30});
 try{
  const read=reader.read(scopes,false,{onScope:item=>received.push(item.scope.objectPath)});
  await assert.rejects(read,{code:'CONTEXT_READ_TIMEOUT'});
  assert.deepEqual(received,['task.md','milestone.md']);
  assert.equal(reader.peek([scopes[0]])[0].result.revision,'current');
  assert.equal(reader.peek([scopes[2]]),null);
  finishParent();await Promise.resolve();assert.equal(reader.peek([scopes[2]]),null);
  slow=false;assert.equal((await reader.read(scopes,true,{onScope:()=>{}})).length,3);
  assert.equal(reader.peek(scopes)[2].result.revision,'current');
 }finally{reader.dispose();}
});

test('a timed-out batch releases request deduplication and cannot overwrite a later successful retry',async()=>{
 let finish,calls=0;const sdk={call:()=>++calls===1?new Promise(resolve=>finish=resolve):Promise.resolve({scopes:scopes.map(scope=>result(scope,'fresh'))})};
 const reader=createContextChangesReader({sdk,project:{},requestTimeout:20});
 try{
  await assert.rejects(reader.read(scopes),{code:'CONTEXT_READ_TIMEOUT'});
  assert.equal((await reader.read(scopes))[0].result.revision,'fresh');
  finish({scopes:scopes.map(scope=>result(scope,'stale'))});await Promise.resolve();
  assert.equal(reader.peek(scopes)[0].result.revision,'fresh');
 }finally{reader.dispose();}
});
