import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultDesktop} from '../src/desktop-model.ts';
import {planLayout,layoutChanges} from '../src/desktop/work-records.ts';
import {fitSavedGaps,inflate,arrange,browserSeed,seedWork,resizePair,desk,homeOf,initial,locate,match,move,pairSize,project,reconcile,select,shared,template,validateWork,type Frame} from '../src/desktop/work-records.ts';
const area={width:1400,height:900};
const frame=(id:string,appId='projects',z=1):Frame=>({id,appId,groupId:'a',normal:{x:8,y:8,width:840,height:620},mode:'normal',minimized:false,z});
const prefs=()=>({...defaultDesktop(),activeGroupId:'b',groups:['a','b','c'].map(id=>({id,icon:'home' as const,name:id,layout:[]})),dock:{iconSize:38,pinnedAppIds:['projects']}});
const saved=(...list:string[])=>project(list.map((id,i)=>frame(id,'projects',i)),area);
test('layout badge uses the same record reservations as restore, with no preview mutations',()=>{
 const s=initial(prefs(),true),d=desk(s,'a');
 let n=0;const uid=()=>String(++n);
 const t=template(saved('P','Q'),.5,uid);
 d.templateId=t.templateId;
 d.items=saved('P','Q','R').map((w,i)=>({...w,slotId:t.slots[i]?.slotId,minimized:i===0}));
 const before=structuredClone(s);
 const plan=planLayout(s,'a',t,d.items,uid);
 assert.deepEqual(plan.map(w=>w.recordId),['P','Q']);
 assert.deepEqual(layoutChanges(d.items,plan,area,.5,.5),{same:false,minimize:1,launch:0});
 assert.deepEqual(s,before);
 assert.equal(layoutChanges(plan,plan,area,.5,.5).same,true);
 assert.equal(layoutChanges([...plan].reverse(),plan,area,.5,.5).same,false);
 const split=plan.map(w=>({...w,mode:'left' as const}));
 assert.equal(layoutChanges(split,split,area,.5,.6).same,false);
});
test('layout preview counts launches and reuses minimized instances',()=>{
 const s=initial(prefs(),true),d=desk(s,'a');
 const before=d.items=saved('A','B');before[0].minimized=true;
 let n=0;const uid=()=>'slot-'+(++n);
 const t=template(saved('A','B','C'),.5,uid);
 const targets=planLayout(s,'a',t,before,uid);
 assert.deepEqual(layoutChanges(before,targets,area,.5,.5),{same:false,minimize:0,launch:1});
 assert(targets.some(w=>w.recordId==='A'&&!w.minimized));
});
test('S3: fresh browser uses only default, upgrade keeps selection, local sizes do not leak',()=>{
 const p=prefs(), catalog=shared(p);
 assert.equal(homeOf(catalog),'a');assert.equal(catalog.activeGroupId,'a');assert.equal(catalog.dock?.iconSize,44);
 assert.deepEqual(initial(catalog).open,['a']);
 const s=initial(p,true);assert.deepEqual(s.open,['a','b','c']);assert.equal(s.selected,'b');assert.equal(s.size,38);
 assert.equal(p.version,3);assert.deepEqual(shared(catalog),catalog);
});
test('S2: explicit zero survives, previously closed desktops retain members until explicitly reopened',()=>{
 const s=initial(prefs(),true);
 assert(!s.desks.has('a'));arrange(s,'a',[],[],[]);
 assert(s.desks.has('a'));arrange(s,'b',saved('P'),['P']);s.open=['a','c'];s.selected='a';
 arrange(s,'b',saved('P'));select(s,'b');assert.equal(s.selected,'a');assert.equal(locate(s,'P'),'b');
 s.open=['a'];select(s,'b',true);assert.equal(s.desks.get('b')?.items.length,1);
});
test('S4: stale layouts cannot resurrect, drop or silently retarget windows',()=>{
 const s=initial(prefs(),true);arrange(s,'a',saved('W','X'),['W','X']);arrange(s,'b',saved('P'),['P']);
 move(s,'W','a','b');
 arrange(s,'a',saved('W','X'));arrange(s,'b',saved('P'));
 assert.deepEqual(desk(s,'a').items.map(x=>x.recordId),['X']);
 assert.deepEqual(desk(s,'b').items.map(x=>x.recordId),['P','W']);
 assert.throws(()=>move(s,'W','a','c'));s.open=['a','b'];assert.throws(()=>move(s,'X','a','c'));
 arrange(s,'a',[],[],['X']);arrange(s,'a',saved('X'));assert(!locate(s,'X'));validateWork(s);
});
test('S5: reserve exact match before filling first empty slot and keep existing minimized match',()=>{
 let n=0;const uid=()=>String(++n);
 const t=template(saved('first','second'),.35,uid);
 const pool=[{...saved('second')[0],slotId:t.slots[1].slotId,minimized:true}];
 const result=match(t,pool,uid);assert.equal(result[1].recordId,'second');assert.notEqual(result[0].recordId,'second');
 assert.equal(result[1].minimized,false);assert.deepEqual(match(t,result,uid),result);
 assert.throws(()=>template(pool,.5,uid));assert(!JSON.stringify(t).includes('recordId'));
});
test('S6: deleted group receives live windows only and is never revived by an old page',()=>{
 const p=prefs(),s=initial(p,true);arrange(s,'b',saved('live','missing'),['live','missing']);
 arrange(s,'a',saved('other'),['other']);s.open=['b','c'];
 p.groups.splice(1,1);const live=new Map([['b',saved('live')]]);
 reconcile(s,p,live);reconcile(s,p,live);validateWork(s);
 assert.equal(s.selected,'a');assert.deepEqual(desk(s,'a').items.map(w=>w.recordId),['other','live']);
 assert.throws(()=>select(s,'b',true));assert.throws(()=>arrange(s,'b',saved('live')));
});
test('S6: projection strips old business parameters and corrupt data fails closed',()=>{
 const sensitive={...frame('A'),search:'task=private',object:{title:'secret'},cloneFrom:'x',command:'generate',path:'/file'};
 const items=project([sensitive],area);
 assert.doesNotMatch(JSON.stringify(items),/private|secret|cloneFrom|generate|file|search|command/);
 const s=initial(prefs());desk(s,'a').items=[...items,...items];assert.throws(()=>validateWork(s));
 desk(s,'a').items=items;items[0].normalRect.width=Infinity;assert.throws(()=>validateWork(s));
});
test('S1: fit the actual two applications before falling back to stacking',()=>{
 const sizes=[{width:540,height:420},{width:620,height:460}] as const;
 assert.equal(pairSize({width:1024,height:720},.35,...sizes),null);
 assert.equal(pairSize({width:1366,height:720},.35,...sizes),540/1360);
 assert.equal(pairSize({width:1600,height:720},.35,...sizes),558/1594);
 assert.equal(pairSize({width:1920,height:380},.35,...sizes),null);
});

test('T3 §13: controlled v1 hand-off into a v3 profile keeps exactly two safe ordinary records',async()=>{
 const {parseDocumentWindowSet}=await import('../../../applications/sdk/src/shared/document-session.js');
 const {recoverWindowGroups}=await import('../src/desktop/workspace-model.ts');
 const legacy=prefs();legacy.groups.pop();
 const bounds={x:12,y:24,width:700,height:510};
 const w={id:'one',appId:'com.ksf.projects',search:'app=demo&task=never',object:{title:'private'},bounds,normal:bounds,mode:'normal',minimized:false,z:1};
 const doc={schemaVersion:1,frontendReleaseId:'0'.repeat(64),windows:[w,{...w,id:'two',groupId:'a',minimized:true,z:2},{...w,id:'tool',appId:'com.ksf.activity-monitor'}],activeId:'one',desktop:false,activeGroupId:'b'};
 assert.throws(()=>parseDocumentWindowSet({...doc,windows:[w,w]}));
 const data=parseDocumentWindowSet(doc),s=initial(legacy,true);
 const frames=recoverWindowGroups(data.windows,legacy.groups,homeOf(legacy),data.activeGroupId);
 for(let n=0;n<2;n++)for(const id of s.open){
  const items=project(frames.filter(x=>x.groupId===id&&x.appId===w.appId),area);
  arrange(s,id,items,items.map(i=>i.recordId));validateWork(s);
 }
 assert.equal(s.selected,'b');
 assert.deepEqual([...s.desks].map(([k,d])=>[k,d.items.map(x=>[x.recordId,x.minimized])]),[['a',[['two',true]]],['b',[['one',false]]]]);
 assert.doesNotMatch(JSON.stringify([...s.desks]),/search|task|object|never|private|tool/);
 assert(!shared(legacy).groups.some(g=>g.windowTemplate));
});

test('a pending layout cannot target a window moved by another page',()=>{
 const s=initial(prefs(),true);
 arrange(s,'a',saved('one'),['one']);
 s.pending.set('b',{templateId:'t',auto:true,items:[{...saved('one')[0],slotId:'p'}]});
 assert.throws(()=>validateWork(s),/布局计划/);
});

test('S4.3: event time wins over delayed writes, independent per desk and split ratio',()=>{
 const s=initial(prefs(),true);
 arrange(s,'a',saved('W','X'),['W','X'],[],.5,100);
 const right={...saved('W')[0],mode:'right' as const};
 arrange(s,'a',[right,...saved('X')],[],[],.65,300);
 arrange(s,'a',saved('W','new'),['new'],['X'],.35,200);
 arrange(s,'b',saved('P'),['P'],[],.35,150);
 resizePair(desk(s,'a'),.4,250);
 assert.deepEqual(desk(s,'a').items.map(x=>[x.recordId,x.mode]),[['W','right'],['new','normal']]);
 assert.equal(desk(s,'a').ratio,.65);assert.equal(desk(s,'b').ratio,.35);
 move(s,'W','a','b');arrange(s,'a',saved('W'),[],[],undefined,140);
 assert.equal(locate(s,'W'),'b');validateWork(s);
});

test('S6.1: late duplicate transfer cannot recreate a deliberately closed record',()=>{
 const p=prefs(),s=initial(p,true);arrange(s,'b',saved('X'),['X']);p.groups.splice(1,1);
 const live=new Map([['b',saved('X')]]);
 reconcile(s,p,live);arrange(s,'a',[],[],['X']);reconcile(s,p,live);
 assert.equal(locate(s,'X'),undefined);
 reconcile(s,p,new Map([['b',saved('X','Y')]]));assert.deepEqual(desk(s,'a').items.map(x=>x.recordId),['Y']);
 validateWork(s);
});

test('S6.5: old browser keeps known desktops, selected desk and local Dock size across a server-first upgrade',()=>{
 const legacy=prefs();legacy.groups.pop();
 const current=shared(prefs());
 const seed=browserSeed({getItem:key=>key==='ksf.config.cache.desktop.v1'?JSON.stringify({domain:'desktop',value:legacy}):null});
 const w=seedWork(current,seed);
 assert.deepEqual([w.open,w.selected,w.size],[['a','b'],'b',38]);
 assert.deepEqual(seedWork(current,{ids:['foreign'],selected:'foreign',size:35}),initial(current));
 assert.equal(browserSeed({getItem:()=>JSON.stringify({domain:'desktop',value:current})}),undefined);
 assert.equal(browserSeed({getItem:()=>'{'}),undefined);
 assert.equal(browserSeed({getItem:key=>key.endsWith('.v2')?JSON.stringify({...legacy,version:2}):null})?.selected,'b');
});

test('restore reduces old gutters to 6px without moving their centers or mutating saved data',()=>{
 const items=project([0,1,2,3].map(i=>({...frame(String(i)),normal:{
  x:i%2?812:0,y:i>=2?412:0,width:i%2?588:800,height:i>=2?488:400
 }})),area);
 const before=structuredClone(items);
 const restored=fitSavedGaps(items,area);
 assert.deepEqual(restored.map(w=>inflate(w.normalRect,area)),[
  {x:0,y:0,width:803,height:403},{x:809,y:0,width:591,height:403},
  {x:0,y:409,width:803,height:491},{x:809,y:409,width:591,height:491}
 ]);
 assert.deepEqual(items,before);
 assert.equal(fitSavedGaps(restored,area),restored);
 const floating=saved('one','two');
 assert.equal(fitSavedGaps(floating,area),floating);
});

test('restore keeps both gutters narrow in a scaled three-column layout',()=>{
 const items=project([0,1,2].map(i=>({...frame(String(i)),normal:{x:i*470,y:0,width:i===2?460:458,height:900}})),area);
 for(const width of [920,1400,1790]){
  const size={width,height:720};
  const [a,b,c]=fitSavedGaps(items,size).map(w=>inflate(w.normalRect,size));
  assert.equal(b.x-a.width,6);
  assert.equal(c.x-b.x-b.width,6);
  assert.equal(c.x+c.width,width);
 }
});
