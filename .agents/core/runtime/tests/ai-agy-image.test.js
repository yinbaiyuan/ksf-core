import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { samplePNG } from './helpers/image.js';
import { generatedImage } from '../src/ai-tasks/executors/agy-image.js';

test('agy only accepts one verified generation in its own directory', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'ksf-agy-artifact-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const id = randomUUID(),
    dir = join(home, '.gemini', 'antigravity-cli', 'brain', id);
  await mkdir(dir, { recursive: true });
  const png = await samplePNG();
  const event = {
    step_update: {
      conversation_id: id,
      state: 'DONE',
      tool_name: 'invoke_subagent',
      subagent_info: { subagents: [{ type_name: 'image-generator' }] },
    },
  };
  const get = (events = [event], start = 0) => generatedImage(home, id, events, start);
  const file = join(dir, 'output.png');
  await writeFile(file, png);
  assert.equal(await get(), png.toString('base64'));
  await assert.rejects(get([{ result: { response: file } }]));
  await assert.rejects(get([event, event]));
  await assert.rejects(get([{ step_update: { ...event.step_update, conversation_id: randomUUID() } }]));
  await assert.rejects(
    get([{ step_update: { ...event.step_update, subagent_info: { subagents: [{ type_name: 'other' }] } } }]),
  );
  await assert.rejects(get([event], Date.now() + 10000));
  await writeFile(join(dir, 'second.png'), png);
  await assert.rejects(get());
  await rm(file);
  if (process.platform !== 'win32') {
    await symlink(join(dir, 'second.png'), file);
    await rm(join(dir, 'second.png'));
    await assert.rejects(get());
  }
});
