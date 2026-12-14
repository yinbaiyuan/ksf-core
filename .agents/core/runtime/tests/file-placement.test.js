import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runContextCommand } from '../src/commands/context.js';

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'ksf placement ')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['@收件箱', '知识/技术', '档案/企业', '项目/试点/成果']) mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, '项目/试点/project.md'), '---\nstatus: active\n---\n# 试点');
  const check = (path, ...opts) => {
    const args = ['placement', '--json', ...(path ? ['--path', path] : []), ...opts];
    const { stdout, exitCode } = runContextCommand(args, root);
    const result = JSON.parse(stdout);
    assert.equal(result.ok, exitCode === 0);
    return result;
  };
  return { root, check };
}

test('no destination asks for a decision and never defaults to an inbox or generic output', t => {
  const { root, check } = fixture(t);
  const before = readdirSync(root, { recursive: true });
  assert.equal(check().errors[0].code, 'PLACEMENT_REQUIRED');
  for (const path of ['output/pdf/a.pdf', 'tmp/test.png', 'artifacts/a', '新建目录/报告', '报告.md',
    '项目/试点/报告.md', '档案/项目/旧项目/成果/a', '知识/不存在/报告.md', '项目/未知/成果/a']) {
    assert.equal(check(path).ok, false, path);
  }
  assert.equal(check('@收件箱/报告.pdf').errors[0].code, 'PLACEMENT_CONFIRM_INBOX');
  assert.ok(check('@收件箱/报告.pdf', '--inbox').ok);
  assert.equal(check('知识/技术/报告.md', '--inbox').ok, false);
  assert.deepEqual(readdirSync(root, { recursive: true }), before);
});

test('verify only the requested delivery, refuse collisions, report changes without deleting other work', t => {
  const { root, check } = fixture(t);
  for (const path of ['项目/试点/成果/试点方案.pdf', '知识/技术/家庭充电.md', '档案/企业/会议.txt', '@收件箱/未分类.txt']) {
    const flags = path.startsWith('@') ? ['--inbox'] : [];
    const plan = check(path, ...flags);
    assert.ok(plan.ok, JSON.stringify(plan.errors));
    const { target, rootDigest } = plan.data;
    assert.equal(target, join(root, path));
    const verify = () => check(path, ...flags, '--verify', '--before', rootDigest);
    assert.equal(verify().ok, false);
    writeFileSync(target, '', { flag: 'wx' });
    assert.equal(verify().ok, false);
    writeFileSync(target, 'example');
    assert.equal(check(path, ...flags).errors[0].code, 'PLACEMENT_CONFLICT');
    assert.equal(verify().data.bytes, 7);
    assert.equal(verify().data.rootChanged, false);
    const extra = mkdtempSync(join(root, 'extra-'));
    assert.equal(verify().data.rootChanged, true);
    assert.deepEqual(readdirSync(extra), []);
  }
});

test('reject invalid paths, stale inputs, archives and redirected parents', t => {
  const { root, check } = fixture(t);
  for (const path of ['知识/技术/../../a', '知识/技术//a', '知识/技术/..\\a', '知识/技术/.hidden', '/知识/技术/a']) {
    assert.equal(check(path).ok, false);
  }
  assert.equal(check('知识/技术/a', '--before', 'bad').ok, false);
  assert.equal(check('知识/技术/a', '--verify', '--before', 'bad').ok, false);
  writeFileSync(join(root, '项目/试点/project.md'), '---\nstatus: archived\n---\n');
  assert.equal(check('项目/试点/成果/a').errors[0].code, 'PLACEMENT_ARCHIVED');
  symlinkSync(root, join(root, '知识/技术/链接'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.equal(check('知识/技术/链接/a').errors[0].code, 'ROUTE_PATH_INVALID');
});
