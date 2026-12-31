import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,symlinkSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {projectManagement,emptyProjectPlan} from '../src/services/project-management.js';
import {runProjectCommand} from '../src/commands/projects.js';

function fixture(t){const root=mkdtempSync(join(tmpdir(),'ksf-pm-'));t.after(()=>rmSync(root,{recursive:true,force:true}));mkdirSync(join(root,'项目/示例/任务'),{recursive:true});writeFileSync(join(root,'项目/示例/project.md'),'---\nname: 示例\n---\n# 示例');writeFileSync(join(root,'项目/示例/任务/旧.md'),'# 旧记录\n保持原文');const plan=emptyProjectPlan();plan.purpose='交付示例成果';plan.goals=[{id:'g1',title:'可用成果',successCriteria:'实际打开'}];plan.stages=[{id:'s1',title:'本阶段',goalIds:['g1'],description:'交付',criteria:[],state:'active'}];plan.currentStageId='s1';const item=(id,dependsOn=[])=>({id,title:id,goalIds:['g1'],stageId:'s1',description:'产物',state:'ready',commitment:'next',priority:'normal',priorityReason:'',owner:'',dueDate:'',dependsOn,blocker:'',nextAction:'完成成果',acceptance:[],links:[],source:null});plan.items=[item('a'),item('b',['a'])];let op=0;const call=(operation='read',data,scope='current')=>projectManagement({root,name:'示例',scope,operation,data});const write=(p=plan,etag=call().data?.etag??'missing',operationId='operation-'+(++op))=>call('write',{plan:p,ifMatch:etag,operationId});return{root,plan,call,write,item};}

test('只读不建文件；保存重开、依赖可做集合与原文不变',t=>{const f=fixture(t);assert.equal(f.call().data.state,'missing');const before=readFileSync(join(f.root,'项目/示例/任务/旧.md'),'utf8');assert.equal(f.call('check').data.valid,true);const w=f.write();assert.deepEqual(w.errors,[]);assert.equal(w.data.revision,1);assert.deepEqual(w.data.projection.ready,['a']);assert.match(w.data.projection.readiness[1].reasons.join(),/等待依赖/);assert.equal(f.call().data.etag,w.data.etag);assert.equal(readFileSync(join(f.root,'项目/示例/任务/旧.md'),'utf8'),before);});
test('并发更新拒绝覆盖、同操作重放对账，不同内容拒绝复用操作号',t=>{const f=fixture(t),a=f.write(f.plan,'missing','stable-operation');assert.equal(a.errors.length,0);const replay=f.write(f.plan,'missing','stable-operation');assert.equal(replay.data.replayed,true);const changed=structuredClone(f.plan);changed.summary='新进展';assert.equal(f.write(changed,'missing','stable-operation').errors[0].code,'PROJECT_PLAN_OPERATION_CONFLICT');assert.equal(f.write(changed,'missing').errors[0].code,'PROJECT_PLAN_CONFLICT');assert.equal(f.call().data.plan.summary,'');assert.equal(f.write(changed,a.data.etag).data.revision,2);});
test('循环依赖、失效引用和无证据关闭均不能损害已保存内容',t=>{const f=fixture(t),base=f.write().data;for(const mutate of [p=>p.items[0].dependsOn=['b'],p=>p.items[0].goalIds=['missing'],p=>p.items[0].state='completed',p=>p.items[0].acceptance=[{id:'c1',text:'真实验收',result:'passed',evidence:[],reviewer:'',reviewedAt:''}],p=>p.stages[0].state='completed']){const p=structuredClone(f.plan);mutate(p);assert(f.write(p,base.etag).errors.length);assert.equal(f.call().data.etag,base.etag);}});
test('证据、事项、阶段分别验收；在制统计不冒充业务完成',t=>{const f=fixture(t);const p=f.plan,c={id:'c1',text:'核对原文',result:'passed',evidence:['项目/示例/任务/旧.md'],reviewer:'测试验收者',reviewedAt:new Date().toISOString()};p.items[0].acceptance=[c];p.items[0].state='completed';const w=f.write();assert.deepEqual(w.errors,[]);assert.equal(w.data.plan.stages[0].state,'active');assert.deepEqual(w.data.projection.ready,['b']);p.items[1].state='in_progress';p.wipLimit=1;const active=f.write(p);assert.equal('capacity' in active.data.projection,false);assert.equal(active.data.projection.activeCount,1);assert.equal(active.data.plan.items[0].state,'completed');});
test('未来格式、损坏、符号链接与归档均保留原件并明确失败',t=>{const f=fixture(t),path=join(f.root,'项目/示例/项目管理.json');for(const body of ['{bad',JSON.stringify({schemaVersion:99})]){writeFileSync(path,body);assert(f.call().errors.length);assert(f.write().errors.length);assert.equal(readFileSync(path,'utf8'),body);}rmSync(path);symlinkSync(join(f.root,'项目/示例/任务/旧.md'),path);assert.equal(f.call().errors[0].code,'FILE_UNSUPPORTED');rmSync(path);f.write();mkdirSync(join(f.root,'档案/项目'),{recursive:true});renameSync(join(f.root,'项目/示例'),join(f.root,'档案/项目/示例'));const r=f.call('read',undefined,'archived');assert.equal(r.errors.length,0);assert.equal(f.call('write',{plan:f.plan,ifMatch:r.data.etag,operationId:'archive-attempt'},'archived').errors[0].code,'PROJECT_PLAN_ARCHIVED');});
test('公共 CLI 使用同一服务；预览不写、非法参数不会创建主件',t=>{const f=fixture(t);const read=runProjectCommand(['management','read','示例','--json'],f.root);assert.equal(JSON.parse(read.stdout).data.state,'missing');assert.equal(runProjectCommand(['management','write','示例','--json'],f.root).exitCode,2);const input=JSON.stringify({plan:f.plan,ifMatch:'missing',operationId:'preview-operation'});const preview=runProjectCommand(['management','write','示例','--data',input,'--dry-run','--json'],f.root);assert.equal(preview.exitCode,0);assert.equal(f.call().data.state,'missing');assert.equal(runProjectCommand(['management','write','示例','--data',input,'--json'],f.root).exitCode,0);assert.equal(f.call().data.revision,1);});
test('来源或证据后续失效仍能读取并告警；非法输入和旧操作回执不覆盖外部修改',t=>{const f=fixture(t);for(const plan of [null,{}, {...f.plan,items:[null]}, {...f.plan,items:[{...f.plan.items[0],acceptance:[{reviewer:4}]}]}])assert(f.call('check',{plan}).errors.length);const initial=f.write(f.plan,'missing','stable-operation').data;const path=join(f.root,'项目/示例/项目管理.json'),raw=JSON.parse(readFileSync(path,'utf8'));raw.plan.summary='外部手动修订';writeFileSync(path,JSON.stringify(raw));assert.equal(f.write(f.plan,initial.etag,'stable-operation').errors[0].code,'PROJECT_PLAN_OPERATION_CONFLICT');assert.equal(f.call().data.plan.summary,'外部手动修订');const p=structuredClone(f.plan);p.items[0].state='completed';p.items[0].acceptance=[{id:'c',text:'核对原文',result:'passed',evidence:['项目/示例/任务/旧.md'],reviewer:'测试者',reviewedAt:new Date().toISOString()}];assert.equal(f.write(p).errors.length,0);rmSync(join(f.root,'项目/示例/任务/旧.md'));assert.equal(f.call().errors.length,0);assert(f.call().data.warnings.some(x=>x.message.includes('证据入口已失效')));assert(f.write(p).errors.length);});

test('旧上限仅保留原值，新计划默认无上限，多项同时推进只作统计',t=>{
 const f=fixture(t);assert.equal('wipLimit' in emptyProjectPlan(),false);
 f.plan.wipLimit=1;f.plan.items=[f.item('a'),f.item('b'),f.item('c')];for(const item of f.plan.items)item.state='in_progress';
 const out=f.write();assert.deepEqual(out.errors,[]);assert.equal(out.data.projection.activeCount,3);assert.equal(out.data.plan.wipLimit,1);assert.equal('capacity' in out.data.projection,false);assert.equal('overCapacity' in out.data.projection,false);
});

test('项目入口、规划、执行、验收和模板引用同一上下文维护规则',()=>{
  const base=new URL('../../abilities/',import.meta.url);
  const rule=new URL('partners/project-manager/references/governance.md',base);
  const anchor='主动维护项目上下文';
  const section=readFileSync(rule,'utf8').split('## '+anchor+'\n')[1].split('\n## ')[0];
  const method='competencies/project-context-maintenance/competency.md';
  const core=readFileSync(new URL(method,base),'utf8');
  for(const term of ['持续授权','成果文件','project-context-maintenance/competency.md']) assert.ok(section.includes(term),term);
  for(const term of ['待确认','没有实质变化就不写','现有文档难以承载','中间稿','当次限制','已覆盖','读回']) assert.ok(core.includes(term),term);
  for(const file of ['assistants/ksf-entry/assistant.md','partners/project-manager/partner.md',
    ...['definition','planning','control','acceptance'].map(step=>'competencies/project-'+step+'/competency.md')]){
    const url=new URL(file,base),source=readFileSync(url,'utf8');
    assert.ok(source.split('---')[1].includes('competency.ksf.project-context-maintenance@0.1.0'),file);
    assert.ok([...source.matchAll(/\]\(([^)]+project-context-maintenance\/competency.md)\)/g)].some(([,ref])=>new URL(ref,url).href===new URL(method,base).href),file);
  }
  for(const file of [
    'assistants/ksf-entry/assistant.md','partners/project-manager/partner.md',
    'partners/project-manager/templates/README.md','competencies/project-control/references/document-context.md',
    ...['planning','control','acceptance'].flatMap(step=>['competency.md','references/process.md'].map(path=>'competencies/project-'+step+'/'+path))
  ]){
    const url=new URL(file,base),source=readFileSync(url,'utf8');
    const links=[...source.matchAll(/\]\(([^)]+)#主动维护项目上下文\)/g)];
    assert.ok(links.some(([,ref])=>new URL(ref,url).href===rule.href),file);
    assert.doesNotMatch(source,/人检查结果后|用户主动要求把材料留作上下文时|用户明确要求留存材料时/,file);
  }
});

test('接续、写回和验收使用同一推进复核规则',()=>{
  const base=new URL('../../abilities/',import.meta.url);
  const rule=new URL('partners/project-manager/references/governance.md',base);
  const shared=new URL('competencies/project-context-maintenance/competency.md',base);
  assert.ok(readFileSync(rule,'utf8').includes('project-context-maintenance/competency.md#推进复核'));
  const section=readFileSync(shared,'utf8').split('## 推进复核\n')[1].split('\n## ')[0];
  for(const term of ['恢复任务','完成条件','next_action','原样保留','清空','条件提交','读回','只读']) assert.ok(section.includes(term),term);
  for(const file of ['assistants/ksf-entry/assistant.md','partners/project-manager/partner.md',
    'competencies/project-control/references/document-context.md',
    ...['control','acceptance'].flatMap(step=>['competency.md','references/process.md'].map(path=>'competencies/project-'+step+'/'+path))]){
    const url=new URL(file,base),source=readFileSync(url,'utf8');
    const links=[...source.matchAll(/\]\(([^)]+)#推进复核\)/g)];
    assert.ok(links.length && links.every(([,ref])=>new URL(ref,url).href===rule.href),file);
    if(file==='competencies/project-control/references/process.md'){
      for(const step of ['restore','save'])assert.match(source.split('## '+step+'：')[1].split('\n## ')[0],/#推进复核/);
    }
  }
});

test('管理入口把保存已有材料交给同一方法，日常提炼不影响专题正文',()=>{
  const base=new URL('../../abilities/',import.meta.url);
  const read=path=>readFileSync(new URL(path,base),'utf8');
  const method=read('competencies/project-context-maintenance/competency.md');
  const purpose=method.split('## 先按用途决定保留范围')[1].split('## 识别增量')[0];
  for(const term of ['进展记录','完整整理','原文保存','用户关键观点与纠偏','案例与反例','完整提示词','review-coverage','retention'])assert.ok(purpose.includes(term),term);
  for(const file of ['assistants/ksf-entry/assistant.md','partners/project-manager/references/governance.md',
    'competencies/project-planning/competency.md',
    'competencies/project-control/references/process.md'])assert.ok(read(file).includes('#先按用途决定保留范围'),file);
  assert.match(read('competencies/project-acceptance/competency.md'),/project-context-maintenance\/references\/coverage.md/);
  const guide=read('competencies/project-context-maintenance/references/coverage.md');
  const request=JSON.parse(guide.split('```json\n')[1].split('\n```')[0]);
  assert.equal(request.mode,'organized');assert.equal(request.sources[0].units[1].kind,'prompt');
});

test('项目交付按用途分开正文和当下沟通，首轮与接续共用一份方法',()=>{
  const base=new URL('../../abilities/',import.meta.url);
  const method=new URL('competencies/project-context-maintenance/competency.md',base);
  const source=readFileSync(method,'utf8');
  const title='项目推进时的正文与回复';
  const section=source.split('## '+title+'\n')[1].split('\n## ')[0];
  for(const term of ['实际推进具体项目任务','普通问答、无关插问','尚未定案','编号上下文文档',
    '正文直达链接','只读','禁存','保存失败','不设行数上限','当场核对','不沿用文章目录'])
    assert.ok(section.includes(term),term);
  assert.match(section,/### 先写正文[^]*### 读回核对[^]*### 再组织回复/);
  assert.doesNotMatch(source,/\d+\s*行|十行/);
  const summary=source.match(/^task_delivery: "(.+)"$/m)[1];
  assert.ok(Buffer.byteLength(summary)<=512);
  for(const term of ['本轮','正文','reply.mjs','按需说全','插问','不限行数'])assert.ok(summary.includes(term),term);
  for(const path of ['partners/project-manager/partner.md','partners/project-manager/references/governance.md',
    'competencies/project-control/references/document-context.md','competencies/project-control/references/professional-handoff.md',
    ...['definition','planning','control','acceptance'].flatMap(stage=>['competency.md','references/process.md'].map(p=>'competencies/project-'+stage+'/'+p))]){
    const url=new URL(path,base),text=readFileSync(url,'utf8');
    const refs=[...text.matchAll(/\]\(([^)]+)#项目推进时的正文与回复\)/g)];
    assert.ok(refs.length && refs.every(([,ref])=>new URL(ref,url).href===method.href),path);
    if (!path.includes('/references/'))assert.match(text.split('---')[1],/\+competency\.ksf\.project-context-maintenance@/);
    assert.doesNotMatch(text,/讨论方案在对话呈现|没有明确要求时在对话给出内容|未要求的总结在对话给出|未要求保存时，可以只在对话里给出内容/);
  }
});

test('项目消息直接取自当前正文导语，核对索引与版本，不重复正文或接受追加文稿',async t=>{
  const {fixture:governanceFixture}=await import('./helpers/governance-fixture.js');
  const {prepareReply}=await import('../../abilities/competencies/project-context-maintenance/scripts/reply.mjs');
  const {hash}=await import('../src/projects/governance/model.js');
  const f=governanceFixture(t);
  assert.deepEqual(f.initialize().errors,[]);
  const name='10方案：选择 (比较).md',path=dirname(f.tp).replaceAll('\\','/')+'/'+name;
  const answer='建议选甲，因为满足上限。\n交付日期待确认。';
  const article='# 方案\n\n> 文档定位\n> 使用方式\n\n'+answer+'\n\n只有原文需要的测算过程\n\n|选项|金额|\n|---|---|\n|甲|170|\n';
  assert.throws(()=>prepareReply(f.root,f.tp,name),/正文入口/);
  assert.deepEqual(f.apply([f.change(f.tp,{context_refs:[{path,role:'方案'}]}),{path,ifMatch:'missing',body:article}]).errors,[]);
  const before=f.read().etag;
  const {message,digest}=prepareReply(f.root,f.tp,name);
  assert.equal(digest,hash(article));assert.ok(message.startsWith(answer));
  assert.match(message,/选择%20%28比较%29\.md\)/);
  assert.ok(message.endsWith(".md)"));assert.doesNotMatch(message,/测算过程|金额|170/);
  assert.equal(f.read().etag,before);
  assert.throws(()=>prepareReply(f.root,f.tp,'../'+name));
  assert.throws(()=>prepareReply(f.root,f.mp,name));
  assert.throws(()=>prepareReply(f.root,f.tp,name,'再讲一遍'),/只需要/);
  for(const lead of ['## 背景','|项目|金额|','- 列表','[看原件](./x)','```sh','> 引用']) {
    writeFileSync(join(f.root,path),'# 标题\n\n'+lead);
    assert.throws(()=>prepareReply(f.root,f.tp,name),/导语/);
  }
  const updated=Array.from({length:12},(_,i)=>'核实条件 '+(i+1)).join('\r\n');
  writeFileSync(join(f.root,path),updated+'\r\n\r\n另一个例子');
  const next=prepareReply(f.root,f.tp,name);
  assert.notEqual(next.digest,digest);
  assert.ok(next.message.startsWith(updated.replaceAll('\r','')));
  assert.doesNotMatch(next.message,/例子/);
  writeFileSync(join(f.root,path),'   ');
  assert.throws(()=>prepareReply(f.root,f.tp,name),/正文为空/);
  rmSync(join(f.root,path));
  assert.throws(()=>prepareReply(f.root,f.tp,name));
});
