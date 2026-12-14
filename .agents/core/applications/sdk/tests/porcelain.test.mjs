import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalogItems, readComponentRecord } from '../src/component-catalog.js';
import { recordData } from '../src/refraction/records.js';

test('every design is searchable and planned items remain free of examples and bindings', () => {
  const guide = readFileSync(new URL('../components/guide.md', import.meta.url), 'utf8');
  const sections = new Map(
    guide
      .split(/^### /m)
      .slice(1)
      .map((text) => [text.split(' ')[0], text]),
  );
  for (const item of catalogItems) {
    const { contract, examples } = readComponentRecord(item.id);
    const d = contract?.design ?? item.design;
    const section = sections.get(item.id);
    assert.ok(d && section, item.id);
    for (const key of ['material', 'interaction', 'interruption'])
      assert.ok(d[key]?.length && section.includes(d[key]), item.id + ' ' + key);
    if (item.delivery === 'planned') {
      assert.equal(contract, null);
      assert.equal(examples.length, 0);
      assert.match(section, /尚未实现/);
    } else {
      for (const example of examples) assert.ok(section.includes(example.file), example.id);
    }
  }
});

test('selecting another project retains the attached object and local uncommitted checks', () => {
  const config = {
    records: [
      { id: 9, name: '试制', date: '2026-12-17', checks: [false, false] },
      { id: 3, name: '评审', date: '2026-12-18' },
    ],
  };
  const { record } = recordData(config);
  const clip = record();
  clip.checks[0] = true;
  config.activeId = 3;
  assert.equal(record().name, '评审');
  const next = config.records.map((r) => (r.id === 3 ? { ...r, archived: true } : r));
  assert.equal(config.mergeRows(next), true);
  assert.equal(record().archived, true);
  assert.equal(config.mergeRows(next), false);
  config.activeId = 9;
  assert.equal(record(), clip);
  assert.equal(record().checks[0], true);
  assert.equal(config.records[0].checks[0], false);
  const renamed = next.map((r) => (r.id === 9 ? { ...r, name: '打样', date: '2026-12-19' } : r));
  assert.equal(config.mergeRows(renamed), true);
  assert.equal(clip.name, '打样');
  assert.equal(clip.date, '2026-12-19');
  config.activeId = 999;
  assert.equal(record(), clip);
});
