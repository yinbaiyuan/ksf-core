import { readFile, rm } from 'node:fs/promises';
import { atomicJSON } from '../store.js';
import { runCodex } from './codex-run.js';

const controller = new AbortController();
const registered = Promise.withResolvers();
controller.signal.addEventListener('abort', () => registered.resolve(false), { once: true });
process.on('message', message => {
  if (message?.type === 'cancel') controller.abort();
  if (message?.type === 'registered') registered.resolve(true);
});
process.on('disconnect', () => controller.abort());
process.on('SIGTERM', () => controller.abort());
if(!process.connected)controller.abort();
const spec = JSON.parse(await readFile(process.argv[2], 'utf8'));
// The supervisor only needs the receipt for reconciliation.
await rm(process.argv[2], {force:true});
let receipt;
try {
  const result = await runCodex(spec, {
    signal: controller.signal,
    onDelta: text => { if (process.connected) process.send({ type: 'delta', text }); },
    onIdentity: async identity => {
      if (process.connected) process.send({ type: 'identity', identity });
      if (identity.pid && !(await registered.promise)) throw Error('launch cancelled');
    },
  });
  receipt = { result };
} catch (error) {
  const known = error.code?.startsWith('AI_');
  receipt = {error:{
    code: known ? error.code : 'AI_CLI_FAILED',
    message: known ? error.message : 'Codex 执行失败或停止，请核对任务诊断。',
    outcomeUnknown: !!error.outcomeUnknown,
    ...(known && error.execution ? {execution:error.execution, usage:error.usage, stopConfirmed:error.stopConfirmed} : {}),
  }};
}
await atomicJSON(spec.receiptPath, { schemaVersion: 1, aiTaskId: spec.aiTaskId, attemptId: spec.attemptId, ...receipt });
if (process.connected) process.send({ type: 'settled' });
process.exit(0);
