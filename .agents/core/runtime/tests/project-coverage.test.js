import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fixture} from './helpers/governance-fixture.js';
import {hash} from '../src/projects/governance/model.js';
import {runProjectCommand} from '../src/commands/projects.js';

function retentionFixture(t) {
  const f=fixture(t);
  assert.deepEqual(f.initialize().errors,[]);
  const file='10方案：实例.md',path=dirname(f.tp)+'/'+file;
  const first='条件只适用于新用户。\r\n',second='只列三条依据，缺失标为未知。';
  const source={id:'reply',text:first+second,units:[
    {id:'limit',kind:'limit',endLine:1,file},
    {id:'template',kind:'prompt',file},
  ]};
  const request={mode:'verbatim',taskId:f.task.id,sources:[source]};
  const write=body=>writeFileSync(join(f.root,path),body);
  write('导读\n'+source.text);
  const review=()=>f.call('review-coverage',request);
  return {f,file,path,first,second,request,source,write,review};
}

test('原文保存从实际版本逐段核对，拒绝漏尾、增字、乱序、换行和用摘要顶替原文',t=>{
  const {f,path,first,second,source,request,write,review}=retentionFixture(t);
  const input=join(f.root,'request.json');
  writeFileSync(input,JSON.stringify(request));
  const cli=runProjectCommand(['governance','review-coverage',f.name,'--from',input,'--json'],f.root);
  assert.equal(cli.exitCode,0);
  const {data}=JSON.parse(cli.stdout);
  assert.deepEqual(data.items.map(x=>[x.startLine,x.endLine,x.match]),[[1,1,'exact'],[2,2,'exact']]);
  assert.deepEqual(data.evidence,[{path,digest:hash('导读\n'+source.text)}]);
  assert.ok(!cli.stdout.includes(second));
  for (const text of [first+'插入'+second,second+first,source.text.replace('\r',''),first+second.slice(1),'# 结论\n有适用条件和模板']){
    write(text);const r=review();assert.equal(r.data.complete,false);assert.ok(r.errors.length);
  }
  write(source.text);source.units.pop();
  assert.equal(review().errors[0].startLine,2);
});

test('完整整理允许跨主题重组，改写须提供实际段落和复核依据，提示词不接受改写',t=>{
  const {f,source,request,second,review,write}=retentionFixture(t);
  const excerpt='仅新客适用。',other='11模板：核对.md';
  const [limit,prompt]=source.units;
  request.mode='organized';prompt.file=other;
  write(excerpt);writeFileSync(join(f.root,dirname(f.tp),other),second);
  limit.rewrite={excerpt};
  assert.equal(review().errors[0].id,'limit');
  limit.rewrite.review='保留了用户范围和排他条件。';
  const r=review();assert.deepEqual(r.errors,[]);
  assert.deepEqual(r.data.items.map(i=>i.match),['reviewed-rewrite','exact']);
  assert.equal(r.data.semanticReview,'caller');assert.equal(r.data.evidence.length,2);
  write('未保留条件。');assert.equal(review().errors[0].id,'limit');write(excerpt);
  prompt.rewrite={excerpt:second,review:'改写'};
  assert.equal(review().errors[0].code,'PROJECT_COVERAGE_INPUT');
  delete prompt.rewrite;request.mode='verbatim';
  assert.equal(review().errors[0].code,'PROJECT_COVERAGE_INPUT');
});

test('覆盖核验限制在指定任务编号正文，拒绝空来源、重复来源、重复分段和越界路径',t=>{
  const {f,source,request,review}=retentionFixture(t);
  for(const data of [{...request,taskId:'unknown'},{...request,sources:[]},
    {...request,sources:[source,source]},{...request,sources:[{...source,text:''}]}]){
    assert.equal(f.call('review-coverage',data).errors[0].code,'PROJECT_COVERAGE_INPUT');
  }
  for(const file of ['task.md','00task.md','10资料/../../他人.md','10资料\\另一个.md','灵感闪现.md','01日志.txt']){
    source.units[0].file=file;assert.equal(review().errors[0].code,'PROJECT_COVERAGE_INPUT');
  }
  source.units[0].file=source.units[1].file;
  source.units[1].endLine=1;assert.equal(review().errors[0].code,'PROJECT_COVERAGE_INPUT');
  delete source.units[1].endLine;
  source.units[1].id=source.units[0].id;assert.equal(review().errors[0].code,'PROJECT_COVERAGE_INPUT');
});

test('保存条件在预演与正式完成时重验，拒绝源被缩短、降级和已变正文，不留额外原文副本',t=>{
  const {f,request,review,source,write,path}=retentionFixture(t);
  const {retention,evidence}=review().data;
  const criteria=[{...f.task.criteria[0],retention}];
  const proof=()=>f.proof({criteria},path,readFileSync(join(f.root,path)));
  const finish=()=>f.change(f.tp,{status:'completed',next_action:null,verification:proof()});
  assert.ok(f.apply([f.change(f.tp,{criteria:[{...criteria[0],retention:{mode:'organized',sources:[]}}]})]).errors.length);
  assert.deepEqual(f.apply([f.change(f.tp,{criteria,status:'active'})]).errors,[]);
  assert.equal(f.apply([finish()]).errors[0].code,'PROJECT_COVERAGE_INPUT');
  assert.equal(f.apply([finish()],{coverage:{...request,mode:'organized'}}).errors[0].code,'PROJECT_COVERAGE_INCOMPLETE');
  const shortened=structuredClone(request);shortened.sources[0].text=source.text.slice(0,-2);
  assert.equal(f.apply([finish()],{coverage:shortened}).errors[0].code,'PROJECT_COVERAGE_INCOMPLETE');
  const preview={operationId:'reviewed-content',ifMatch:f.read().etag,changes:[finish()],coverage:request};
  assert.deepEqual(f.call('apply',preview,true).errors,[]);
  write('缩短版');
  assert.ok(f.call('apply',preview).errors.length);
  assert.equal(f.apply([finish()],{coverage:request}).errors[0].code,'PROJECT_COVERAGE_INCOMPLETE');
  write('导读\n'+source.text);
  const other=dirname(f.tp)+'/11摘要.md';writeFileSync(join(f.root,other),'摘要');
  const wrong=finish();wrong.metadata.verification=f.proof({criteria},other,'摘要');
  assert.equal(f.apply([wrong],{coverage:request}).errors[0].code,'PROJECT_COVERAGE_INPUT');
  const sameBatch={path,ifMatch:evidence[0].digest,body:'导读\n'+source.text+'\n修改'};
  const changed=finish();changed.metadata.verification=f.proof({criteria},path,sameBatch.body);
  assert.equal(f.apply([sameBatch,changed],{coverage:request}).errors[0].code,'PROJECT_COVERAGE_INPUT');
  const done=f.apply([finish()],{coverage:request});
  assert.deepEqual(done.errors,[]);assert.deepEqual(f.read().stale,[]);
  const journal=JSON.parse(readFileSync(join(f.root,'.agents/runtime-data/projects/governance/operations',done.data.operationId+'.json')));
  assert.equal(journal.coverage,undefined);
  assert.ok(!readFileSync(join(f.root,f.tp),'utf8').includes(source.text.slice(-10)));
});
