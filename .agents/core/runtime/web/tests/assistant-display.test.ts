import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abilityType, typeNames } from '../../../applications/conversations/src/model.ts';
import type { Ability } from '../../../applications/conversations/src/types.ts';

test('current and historical assistant abilities share a visible group without mutating historical IDs', () => {
  const old = { id: 'workflow.demo.test' } as Ability;
  const current = { id: 'assistant.demo.test' } as Ability;
  assert.equal(abilityType(current), 'assistant');
  assert.equal(abilityType(old), 'assistant');
  assert.equal(typeNames[abilityType(old)], '助理');
  assert.equal(old.id, 'workflow.demo.test');
  const former = { id: 'cooperation.demo.test' } as Ability;
  assert.equal(abilityType(former), 'assistant');
  assert.equal(former.id, 'cooperation.demo.test');
  for (const type of ['partner', 'competency', 'data-package']) {
    assert.equal(abilityType({ id: `${type}.demo.test` } as Ability), type);
  }
});
