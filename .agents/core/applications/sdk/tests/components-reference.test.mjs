import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir, mkdtemp, copyFile, rm, symlink, readdir, realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, dirname, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {queryComponents, runComponentsCLI} from '../server/components/query.mjs';
import {loadRegistry, registryFiles, digest} from '../server/components/registry.mjs';
import {readComponentRecord, catalogItems} from '../src/component-catalog.js';
const sdk = fileURLToPath(new URL('../', import.meta.url));
const web = resolve(sdk, '../../runtime/web');
const exec = promisify(execFile);
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n');
import {fixture, seal} from './helpers/components-fixture.mjs';

test('unknown selectors, malformed flags and missing targets never return fallback example code', async () => {
  const unknown = await queryComponents({operation: 'read', selector: 'UNKNOWN-00'}); assert.equal(unknown.ok, false);
  const example = await queryComponents({operation: 'example', selector: 'button.missing'}); assert.equal(example.ok, false); assert.equal(example.error.code, 'EXAMPLE_NOT_FOUND');
  const noTarget = await queryComponents({operation: 'example', selector: 'button.basic'}); assert.equal(noTarget.ok, false); assert.equal(noTarget.example, null);
  assert.equal((await queryComponents({operation: 'read', selector: 'Button', appDir: {}})).ok, false);
  for (const args of [['read', 'Button', '--app-dir'], ['read', 'Button', '--wat'], ['search', '--limit', 'NaN'], ['example', 'Button'], ['read', 'Button', '--json', '--json']]) assert.equal((await runComponentsCLI(args)).ok, false);
  const cli = join(sdk, 'scripts/ksf-app.mjs');
  const help = JSON.parse((await exec(process.execPath, [cli, 'components', '--help', '--json'])).stdout); assert.equal(help.ok, true); assert.deepEqual(help.help.operations.map(entry=>entry.split(' ')[0]).sort(), ['example','guide','read','search']);
  try {await exec(process.execPath, [cli, 'components', 'example', 'EXT-01', '--json']); assert.fail('must return nonzero');}
  catch (error) {assert.equal(error.code, 1); assert.equal(JSON.parse(error.stdout).error.code, 'COMPONENT_NOT_IMPLEMENTED');}
});


test('reference targets upgrade independently of adoption, and floating sources or planned adoption are rejected', async t => {
  const f=await fixture(t),file=join(f.target,'components/references.json'),references=await read(file);
  references.baseline.version='6.8.0';
  references.components['ACT-01'].target=references.components['ACT-01'].target.map(source=>({...source,version:'6.8.0',sourceUrl:source.sourceUrl.replace('/6.7.1/','/6.8.0/'),documentationUrl:source.documentationUrl.replace('/6.7.1/','/6.8.0/')}));
  await save(file,references);await seal(f.target);
  let registry=await loadRegistry(f.target);assert.equal(registry.references.components['ACT-01'].adopted[0].version,'6.7.1');
  const pinnedSource=references.components['ACT-01'].target[0];
  pinnedSource.sourceUrl='https://github.com/ant-design/ant-design/blob/6.8.0/components/button/button.tsx';await save(file,references);await seal(f.target);await loadRegistry(f.target);
  pinnedSource.sourceUrl=pinnedSource.sourceUrl.replace('/6.8.0/','/6.7.1/');await save(file,references);await seal(f.target);await assert.rejects(loadRegistry(f.target),{code:'COMPONENT_REFERENCE_INVALID'});
  pinnedSource.sourceUrl=pinnedSource.sourceUrl.replace('/6.7.1/','/6.8.0/');
  references.components['ACT-01'].target[0].documentationUrl='https://ant.design/components/button/';await save(file,references);await seal(f.target);
  await assert.rejects(loadRegistry(f.target),{code:'COMPONENT_REFERENCE_INVALID'});
  references.components['ACT-01'].target[0].documentationUrl='https://github.com/ant-design/ant-design/blob/6.8.0/components/button/index.en-US.md';
  references.components['EXT-01'].adopted=references.components['ACT-01'].adopted;await save(file,references);await seal(f.target);
  await assert.rejects(loadRegistry(f.target),{code:'COMPONENT_REFERENCE_INVALID'});
});

test('free Kokonut sources are individually pinned; compositions verify actual dependencies without a business export', async t => {
  const registry = await loadRegistry(sdk), coverage = registry.references.coverage.filter(row => row.library === 'Kokonut UI');
  assert.equal(coverage.length,116); assert.equal(new Set(coverage.map(row=>row.component)).size,116);
  for(const row of coverage){assert.ok(row.ksfIds.every(id=>registry.items.some(item=>item.id===id)));const source=registry.references.components[row.ksfIds[0]].target.find(source=>source.id===row.referenceId);assert.equal(source.version,'655ec61161aff87721e4c60c3cc4dc3329f3e80e');assert.equal(source.license,'MIT');assert.match(source.sourceUrl,/kokonut-labs\/kokonutui\/blob\/[a-f0-9]{40}\//);}
  const f=await fixture(t), result=await f.query({operation:'example',selector:'kokonut.cart-button'});
  assert.equal(result.ok,true,JSON.stringify(result.error));assert.equal(result.binding,null);assert.match(result.example.source,/from '@ksf\/sdk\/component-examples\/shopping-cart-view'/);
  const file=join(f.target,'package.json'),pkg=await read(file);delete pkg.exports['./component-examples/shopping-cart-view'];await save(file,pkg);
  const missing=await f.query({operation:'example',selector:'kokonut.cart-button'});assert.equal(missing.ok,false);assert.equal(missing.example,null);assert.equal(missing.targetSupport.reason,'SDK_EXPORT_MISSING');
});

test('offline design guide covers every record and example and never grants target support', async () => {
  const out=await runComponentsCLI(['guide','full','--json']);
  assert.equal(out.ok,true);
  assert.equal(out.canGenerateSdkUsage,false);
  assert.equal(out.guide.format,'markdown');
  const {catalogItems,componentContracts}=await import('../src/component-catalog.js');
  const source=out.guide.source;
  for(const phrase of ['同档等高','上图标下文字','96 × 32','28 × 28','减少动态']) assert.ok(source.includes(phrase),phrase);
  for(const {id} of catalogItems)assert.ok(source.includes('### '+id+' ·'),id);
  for(const {examples} of componentContracts)for(const e of examples)assert.ok(source.includes('](../'+e.file+')'),e.id);
  assert.equal((await runComponentsCLI(['guide','Button'])).ok,false);
  assert.equal((await runComponentsCLI(['guide','--app-dir','.'])).ok,false);
});

test('guide starts small and follows a chapter, group, component or planned entry without granting support', async () => {
  async function read(...args) {
    const result = await runComponentsCLI(['guide', ...args, '--json']);
    assert.equal(result.ok, true);
    assert.equal(result.canGenerateSdkUsage, false);
    return result.guide.source;
  }
  const index = await read();
  assert.ok(index.length < 1200);
  assert.equal(index, await readFile(join(sdk, 'components/guide-index.md'), 'utf8'));
  for (const phrase of ['rule:12', 'group:actions', 'guide ACT-01', 'example button.basic', '--app-dir', 'canGenerateSdkUsage'])
    assert.ok(index.includes(phrase), phrase);
  assert.doesNotMatch(index, /### ACT-01|设计与验收/);
  const icons = await read('rule:8');
  assert.ok(index.includes('rule:8'));
  for (const phrase of ['陶瓷材质视觉基准', '塑料感', '金属感', '玻璃感', '批量制作前先验样板', '暂停扩量'])
    assert.ok(icons.includes(phrase), phrase);
  const reference = 'src/porcelain-reference.png';
  assert.ok(icons.includes('(./' + reference + ')'));
  const integrity = JSON.parse(await readFile(join(sdk, 'components/integrity.json'), 'utf8'));
  assert.ok(integrity.files[reference]);
  const chapter = await read('rule:12');
  assert.match(chapter, /输入面略内凹/);
  assert.doesNotMatch(chapter, /## 可复用尺度/);
  const group = await read('group:actions');
  assert.match(group, /ACT-01 · 按钮/);
  assert.doesNotMatch(group, /INP-01|button.basic|设计与验收/);
  const item = await read('act-01');
  assert.match(item, /button.basic/);
  assert.doesNotMatch(item, /### ACT-02|~~~~tsx/);
  const planned = await read('EXT-01');
  assert.match(planned, /尚未实现/);
  assert.doesNotMatch(planned, /推荐先试|components example/);
  for (const bad of ['rule:0','rule:12extra','group:unknown','ACT-999']) {
    const result = await runComponentsCLI(['guide', bad]);
    assert.equal(result.error.code, 'COMPONENT_GUIDE_NOT_FOUND');
    assert.equal(result.guide, undefined);
  }
});

test('every guide section stays aligned with the complete document', async () => {
  const {guideSection, guideChapters} = await import('../src/component-guide.js');
  const {groups,contracts} = await loadRegistry(sdk);
  const standard = await readFile(join(sdk,'DESIGN.md'),'utf8');
  const inventory = await readFile(join(sdk,'components/guide.md'),'utf8');
  const read = selector => guideSection(standard,groups,contracts,selector);
  const example = read('rule:10');
  assert.match(example, /<StackedTool\b[^>]*artwork=/);
  assert.match(example, /actions=\{\[\]\}/);
  assert.doesNotMatch(example, /from ['"]lucide-react['"]/);
  assert.match(read('rule:8'), /写实物件/);
  for (const chapter of guideChapters(standard)) assert.ok(standard.includes(read(chapter.selector)));
  for (const group of groups) {
    const summary = read('group:' + group.id);
    assert.equal(summary.split('\n').filter(line => line.startsWith('- ')).length, group.items.length);
    for (const item of group.items) {
      assert.ok(summary.includes(item.id + ' · ' + item.label));
      const section = read(item.id);
      assert.equal(section.match(/^### /gm).length, 1);
      assert.ok(inventory.includes(section.slice(section.indexOf('### ')).split('\n\n接入前用')[0]),item.id);
    }
  }
});
