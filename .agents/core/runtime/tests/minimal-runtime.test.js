import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { types, protectedPaths } from '../src/objects/schema.js';
import { objectQuery, objectMutation } from '../src/services/objects.js';
import { contextCapabilities } from '../src/services/context.js';

const repository = fileURLToPath(new URL('../../../../', import.meta.url));
const entryText = readFileSync(join(repository, '.agents/core/abilities/assistants/ksf-entry/assistant.md'), 'utf8');
const runtimeReference = 'assistant.ksf.entry@' + entryText.match(/^version: (\d+\.\d+\.\d+)$/m)[1];
const runtimeNames = ['ability-route', 'project-route'];
const startupNames = [];
const dependencyIds = ['project-context-maintenance', ...runtimeNames, 'knowledge-route', 'persona-maintenance', 'inbox-maintenance', 'archive-maintenance'].map(name => 'competency.ksf.' + name);
const userFolders = ['项目', '知识', '@收件箱', '档案', ...Object.values(types).map(type => type.user)];

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'ksf minimal runtime ')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(join(repository, '.agents/core/abilities'), join(root, '.agents/core/abilities'), { recursive: true });
  cpSync(join(repository, 'AGENTS.md'), join(root, 'AGENTS.md'));
  writeFileSync(join(root, '.agents/core/manifest.yaml'), 'name: KSF\nversion: 0.0.1\n');
  for (const folder of userFolders) mkdirSync(join(root, folder), { recursive: true });
  const query = (type, operation, reference, options = {}) => objectQuery({ root, type, operation, reference, ...options });
  return { root, query };
}

function files(path) {
  return readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap(entry => {
    const target = join(path, entry.name);
    return entry.isDirectory() ? files(target).map(([name, bytes]) => [entry.name + '/' + name, bytes])
      : [[entry.name, readFileSync(target).toString('base64')]];
  });
}

test('shipped definitions resolve the minimal runtime in a fresh root with empty user assets', t => {
  const f = fixture(t);
  const resource = join(f.root, '.agents/core/abilities/competencies/project-route/resources');
  mkdirSync(resource);
  writeFileSync(join(resource, 'unused.txt'), 'UNREAD_RESOURCE_SENTINEL');
  const before = files(f.root);
  for (const type of Object.keys(types)) {
    const listed = f.query(type, 'list');
    assert.equal(listed.data.complete, true, JSON.stringify(listed.errors));
    for (const row of listed.data.objects) assert.equal(f.query(type, 'check', row.id).data.valid, true, row.id);
  }
  const entry = f.query('assistant', 'read', runtimeReference);
  assert.deepEqual(entry.errors, []);
  assert.deepEqual(entry.data.references.filter(row => row.kind !== 'file').map(row => row.id), dependencyIds);
  assert.deepEqual(entry.data.references.filter(row => row.kind === 'file').map(row => row.path), ['USER.md', 'BOT.md']);
  assert.deepEqual(entry.data.expanded.filter(row => row.kind !== 'file').map(row => row.object.id), startupNames.map(name => 'competency.ksf.' + name));
  for (const ref of entry.data.references) {
    if (ref.kind === 'file') continue;
    assert.equal(ref.reference, ref.id + '@' + ref.version);
    const read = f.query(ref.id.split('.')[0], 'read', ref.id + '@' + ref.version, { source: ref.source });
    assert.deepEqual(read.errors, []);
    assert.equal(read.data.object.protected, Object.hasOwn(protectedPaths, ref.id));
    assert.ok(!JSON.stringify(read).includes('UNREAD_RESOURCE_SENTINEL'));
  }
  assert.equal(contextCapabilities(f.root).data.complete, true);
  assert.deepEqual(files(f.root), before);
  for (const folder of userFolders) assert.deepEqual(files(join(f.root, folder)), []);
  assert.equal(existsSync(join(f.root, '源档')), false);
  for (const path of ['USER.md', 'BOT.md', 'MEMORY.md']) assert.equal(existsSync(join(f.root, path)), false);
});

test('protected runtime competencies resist real and preview mutations and cannot be taken over by user copies', t => {
  const f = fixture(t);
  for (const name of runtimeNames) {
    const id = 'competency.ksf.' + name;
    const version = f.query('competency', 'read', id, { source: 'system' }).data.object.version;
    const target = join(f.root, types.competency.user, id);
    mkdirSync(target);
    writeFileSync(join(target, 'competency.md'), `---\nid: ${id}\nname: forged\nstatus: active\ndescription: forged\nversion: ${version}\nuser_revision: 1\n---\nFORGED_BODY\n`);
    const before = files(f.root);
    for (const dryRun of [false, true]) for (const operation of ['write', 'remove']) {
      assert.throws(() => objectMutation({ root: f.root, type: 'competency', operation, id, input: { body: 'replace' }, dryRun }), { code: 'OBJECT_PROTECTED' });
    }
    const read = f.query('competency', 'read', id + '@' + version);
    assert.equal(read.data.object.source, 'system');
    assert.ok(!read.data.object.body.includes('FORGED_BODY'));
    assert.throws(() => f.query('competency', 'read', id, { source: 'user' }), { code: 'OBJECT_PROTECTED' });
    assert.deepEqual(files(f.root), before);
  }
});

test('complete discovery cannot hide a missing required runtime definition from entry read/check', t => {
  const f = fixture(t);
  rmSync(join(f.root, '.agents/core/abilities/competencies/project-route'), { recursive: true });
  // Discovery is an inventory of Assistant/Partner summaries, not a dependency certificate.
  assert.equal(contextCapabilities(f.root).data.complete, true);
  const read = f.query('assistant', 'read', 'assistant.ksf.entry');
  assert.ok(read.errors.some(error => error.code === 'OBJECT_NOT_FOUND'));
  assert.equal(f.query('assistant', 'check', 'assistant.ksf.entry').data.valid, false);
});

test('project planning remains an ordinary derivable competency after import retirement', t => {
  const f = fixture(t), id = 'competency.ksf.project-planning';
  const system = f.query('competency', 'read', id);
  assert.deepEqual(system.errors, []);
  assert.equal(system.data.object.protected, false); assert.equal(system.data.object.source, 'system');
  const target = join(f.root, types.competency.user, id); mkdirSync(target);
  writeFileSync(join(target, 'competency.md'), `---\nid: ${id}\nname: planning derivative\ndescription: scoped custom method\nstatus: active\nversion: ${system.data.object.version}\nuser_revision: 1\nreferences: []\n---\nCustom planning method.\n`);
  const read = f.query('competency', 'read', id + '@' + system.data.object.version);
  assert.deepEqual(read.errors, []); assert.equal(read.data.object.source, 'user');
  const runtime = f.query('assistant', 'read', runtimeReference);
  assert.deepEqual(runtime.errors, []); assert.ok(!runtime.data.references.some(row => row.id === id));
  const manager = f.query('partner', 'read', 'partner.ksf.project-manager');
  assert.deepEqual(manager.errors, []); assert.ok(manager.data.references.some(row => row.id === id && row.source === 'user'));
  assert.ok(!JSON.stringify(contextCapabilities(f.root).data).includes('competency.ksf.project-intake'));
  assert.throws(() => f.query('competency', 'read', 'competency.ksf.project-intake'), { code: 'OBJECT_NOT_FOUND' });
  assert.ok(!existsSync(join(f.root, '.agents/core/abilities/competencies/project-intake')));
});

test('entry dependencies use exact runtime versions without substituting a user definition', t => {
  const f = fixture(t);
  const path = join(f.root, '.agents/core/abilities/competencies/project-route/competency.md');
  writeFileSync(path, readFileSync(path, 'utf8').replace(/^version: \d+\.\d+\.\d+$/m, 'version: 9.0.0'));
  const check = f.query('assistant', 'check', 'assistant.ksf.entry');
  assert.equal(check.data.valid, false);
  assert.ok(check.errors.some(error => error.code === 'OBJECT_VERSION_MISMATCH'));
});

test('real CLI resolves the copied runtime from unrelated cwd without creating user contents', t => {
  const f = fixture(t), deployed = join(f.root, '.agents/core/runtime');
  cpSync(join(repository, '.agents/core/runtime/src'), join(deployed, 'src'), { recursive: true });
  cpSync(join(repository, '.agents/core/runtime/package.json'), join(deployed, 'package.json'));
  const cli = join(deployed, 'src/cli.js');
  const launch = args => {
    const result = spawnSync(process.execPath, [cli, ...args, '--json'], { cwd: tmpdir(), encoding: 'utf8', env: { ...process.env, PATH: '' } });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(result.stderr, '');
    return JSON.parse(result.stdout);
  };
  assert.equal(launch(['context', 'capabilities']).data.complete, true);
  const entry = launch(['assistant', 'read', runtimeReference]);
  for (const dependency of entry.data.references.filter(row => row.kind !== 'file')) assert.equal(launch([dependency.id.split('.')[0], 'check', dependency.id + '@' + dependency.version, '--source', dependency.source]).data.valid, true);
  for (const folder of userFolders) assert.deepEqual(files(join(f.root, folder)), []);
  assert.equal(existsSync(join(f.root, '源档')), false);
  for (const path of ['USER.md', 'BOT.md', 'MEMORY.md']) assert.equal(existsSync(join(f.root, path)), false);
});
