import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {spawn} from 'node:child_process';
import {fixture} from './helpers/governance-fixture.js';
import {taskExecution,executionStatus} from '../src/projects/task-execution.js';
import {projectGovernance} from '../src/services/project-governance.js';
import {bindCurrentWork,readCurrentWork,executeCurrentTask} from '../src/services/work-context.js';
import {digest} from '../src/projects/governance/model.js';
function ready(t){
 const f=fixture(t),mp=f.mp.replace('/M1-','/M01-'),tp=f.tp.replace('/M1-','/M01-').replace('/T1-','/T00-').replace('/task.md','/00task.md');
 f.p.milestones=[{id:'m1',path:mp}];f.p.focus_milestones=[{id:'m1',path:mp}];f.p.wip_limit=1;f.m.tasks=[{id:'t1',path:tp}];f.task.task_code='T00';f.task.milestone.path=mp;f.task.status='active';
 assert.deepEqual(f.apply([f.change(f.pp,f.p),f.change(mp,f.m),f.change(tp,f.task)]).errors,[]);return {...f,mp,tp};
}
function staleClaim(f,body){const folder=join(f.root,'.agents/runtime-data/projects/executions');mkdirSync(folder,{recursive:true});const path=join(folder,digest('t1')+'.json');writeFileSync(path,body);return path;}
test('retired ownership actions allow multiple chats and create no execution records',t=>{
 const f=ready(t),before=readFileSync(join(f.root,f.tp));
 for(const chatId of ['a','b'])for(const action of ['status','acquire','check','release','takeover']){
  const out=taskExecution(f.root,{chatId,action,taskRef:f.tp});assert.equal(out.mode,'parallel');assert.equal(out.claim,null);assert.equal(out.blocked,false);assert.equal(out.supported,false);
 }
 assert(!existsSync(join(f.root,'.agents/runtime-data/projects/executions')));assert.deepEqual(readFileSync(join(f.root,f.tp)),before);
});
test('historical and corrupt ownership records never block reads, edits, bindings or switches',t=>{
 const f=ready(t),path=staleClaim(f,'{broken historical record');
 const current={schemaVersion:1,goal:'同任务不同文档',status:'active',ownership:{state:'bound',target:{kind:'project',name:f.name,scope:'current'}},executor:null,methods:[],files:[],taskRef:f.tp};
 for(const sessionId of ['parallel-a','parallel-b']){
  const o={root:f.root,identity:{host:'codex',sessionId}};bindCurrentWork({...o,current,ifMatch:'missing'});const w=readCurrentWork(o);assert.equal(w.execution,null);assert.equal(w.executionBlocked,false);assert.equal(executeCurrentTask({...o,input:{action:'acquire'}}).mode,'parallel');
  bindCurrentWork({...o,current:null,ifMatch:w.etag});
 }
 assert.deepEqual(f.read().executionClaims,{});assert.equal(executionStatus(f.root,f.tp,'b').claim,null);
 assert.deepEqual(projectGovernance({root:f.root,name:f.name,operation:'apply',data:{operationId:'edit-with-retired-token',ifMatch:f.read().etag,changes:[f.change(f.tp,{next_action:'共同汇总'})],execution:{task_id:'t1',token:'retired-token'}}},{chatId:'another-chat'}).errors,[]);
 assert.equal(readFileSync(path,'utf8'),'{broken historical record');
});
test('different chats can update the same task; stale file versions still reject overwrites',t=>{
 const f=ready(t),old=f.read().documents.find(d=>d.path===f.tp);
 const save=(id,chatId,change)=>projectGovernance({root:f.root,name:f.name,operation:'apply',data:{operationId:id,ifMatch:f.read().etag,changes:[change]}},{chatId});
 assert.deepEqual(save('parallel-save-first','a',{path:f.tp,ifMatch:old.etag,metadata:{next_action:'来自A的已核实进展'}}).errors,[]);
 const conflict=save('parallel-save-stale','b',{path:f.tp,ifMatch:old.etag,metadata:{owner:'B'}});assert(conflict.errors.some(e=>e.code==='PROJECT_GOVERNANCE_CONFLICT'));
 assert.deepEqual(save('parallel-save-merged','b',f.change(f.tp,{owner:'B'})).errors,[]);
 const latest=f.read().documents.find(d=>d.path===f.tp);assert.equal(latest.metadata.owner,'B');assert.equal(latest.metadata.next_action,'来自A的已核实进展');
});
test('two native processes save different numbered documents within the same task',async t=>{
 const f=ready(t),moduleURL=new URL('../src/services/project-governance.js',import.meta.url).href,script=[
  'import {projectGovernance} from '+JSON.stringify(moduleURL)+';',
  'const [root,name,path,chatId]=process.argv.slice(1);',
  'for(let attempt=0;attempt<100;attempt++){',
  ' const read=projectGovernance({root,name});if(read.errors.length){await new Promise(r=>setTimeout(r,10));continue;}const state=read.data;',
  ' const out=projectGovernance({root,name,operation:"apply",data:{operationId:"parallel-numbered-"+chatId,ifMatch:state.etag,changes:[{path,ifMatch:"missing",body:"# "+chatId+"\\n\\n事实原件"}]}},{chatId});',
  ' if(!out.errors.length){process.stdout.write("saved");break;}',
  ' if(!out.errors.every(e=>["PROJECT_LOCKED","PROJECT_GOVERNANCE_CONFLICT","PROJECT_GOVERNANCE_PENDING","PROJECT_TRANSITION_PENDING"].includes(e.code)))throw Error(JSON.stringify(out.errors));',
  ' if(attempt===99)throw Error("concurrent save retry exhausted");',
  ' await new Promise(r=>setTimeout(r,10));',
  '}'
 ].join('\n');
 const paths=['11调研：访谈发现.md','12分析：场景比较.md'].map(n=>dirname(f.tp)+'/'+n);
 const child=(path,i)=>new Promise((resolve,reject)=>{const p=spawn(process.execPath,['--input-type=module','-e',script,f.root,f.name,path,'window-'+i]);let out='',err='';p.stdout.on('data',b=>out+=b);p.stderr.on('data',b=>err+=b);p.once('error',reject);p.once('close',code=>code?reject(Error(err)):resolve(out));});
 assert.deepEqual(await Promise.all(paths.map(child)),['saved','saved']);for(const path of paths)assert.match(readFileSync(join(f.root,path),'utf8'),/事实原件/);assert.equal(f.read().contextEntries.filter(e=>paths.includes(e.path)).length,2);
});
test('unlimited task starts preserve exact active/review statistics and dependency checks',t=>{
 const f=ready(t),m=f.read().documents.find(d=>d.path===f.mp),refs=[],changes=[];
 for(let i=1;i<=51;i++){const code='T'+String(i).padStart(2,'0'),path=dirname(f.mp)+'/'+code+'-并行/00task.md',id='parallel_'+i;refs.push({id,path});changes.push({path,ifMatch:'missing',metadata:{...f.task,id,task_code:code,status:i===1?'review':'active',milestone:{id:'m1',path:f.mp}},body:'# 并行任务\n'});}
 const out=f.apply([f.change(f.mp,{tasks:[...m.metadata.tasks,...refs]}),...changes]);assert.deepEqual(out.errors,[]);assert.equal(out.data.projection.activeCount,52);assert.equal(out.data.projection.counts.review,1);assert(!('capacity' in out.data.projection));assert(!('overCapacity' in out.data.projection));
 assert(f.apply([f.change(refs[0].path,{depends_on:[{id:'t1',path:f.tp}]})]).errors.length);
});
