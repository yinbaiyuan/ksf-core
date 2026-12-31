// The native stdio connection belongs to the Run. Reopening the host only
// observes its journal; it must never spawn a second process for the same Run.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { platform } from '../platform/index.js';
import { liveIdentity } from '../services/service-lock.js';
import { rm, stat } from 'node:fs/promises';
import { atomicJSON, readJSON } from './store.js';
import { fail, requireAI } from './schema.js';
import { execute, event } from './agent-run.js';
import { openAgent } from './executors/agent.js';
import { executionEnvironment, processGone } from './executors/codex.js';

const file = fileURLToPath(import.meta.url);
export const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
async function worker(root, path, token) {
  const r = await readJSON(path),
    dir = dirname(path),
    sessionPath = join(dirname(dir), 'session.json');
  if (r.worker !== token || r.dir !== dir || r.status !== 'running' || r.pid !== process.pid || !r.processStart)
    throw Error('invalid launch');
  const s = await readJSON(sessionPath);
  const job = { controller: new AbortController() };
  let writes = Promise.resolve(),
    version = r.version,
    checking = false,
    done = false;
  function save() {
    const copy = structuredClone(r);
    version = r.version;
    return (writes = writes.then(() => atomicJSON(path, copy)));
  }
  async function check() {
    if (checking || done) return;
    checking = true;
    try {
      const stop = await readJSON(join(dir, 'stop.json'), null);
      if (stop) job.controller.abort(stop.reason);
      const cmd = await readJSON(join(dir, 'command.json'), null);
      if (cmd && cmd.worker === token && cmd.id !== r.ackId && !job.controller.signal.aborted) {
        const valid =
          cmd.type === 'answer'
            ? r.question?.id === cmd.question && r.status === 'waiting'
            : job.native && r.status === 'running' && cmd.correction === r.correction;

        try {
          if (!valid) throw Error();
          if (cmd.type === 'answer') job.answer(cmd.data);
          else await job.native.steer(cmd.data);
          event(r, cmd.type === 'answer' ? 'answered' : 'steer', cmd.data);
          r.commandError = false;
        } catch {
          r.commandError = true;
        }
        r.ackId = cmd.id;
        if (!done) await save();
      }
      if (!done && !r.finishedAt && r.version !== version) await save();
    } finally {
      checking = false;
    }
  }
  const timer = setInterval(() => check().catch(() => job.controller.abort('storage')), 150);
  try {
    await execute(r, job, {
      root,
      s,
      env: process.env,
      open: openAgent,
      save: async () => {
        if (r.finishedAt) done = true;
        await save();
      },
      saveSession: (value) => atomicJSON(sessionPath, value),
    });
  } finally {
    done = true;
    clearInterval(timer);
    await writes;
    await rm(join(dir, 'command.json'), { force: true });
  }
}
if (process.argv[1] === file) {
  const granted = await new Promise((resolve) => {
    process.once('message', (token) => resolve(token === process.argv[4]));
    process.once('disconnect', () => resolve(false));
    if (!process.connected) resolve(false);
  });
  if (process.connected) process.disconnect();
  if (granted) await worker(...process.argv.slice(2));
}

export function workerStopped(r) {
  if (r.launchBarrier === 1) {
    if (r.pid === undefined) return r.nativePid === undefined; // No permit could have been sent.
    if (!processGone(r.pid, true)) return false;
    return !r.nativePid || processGone(r.nativePid);
  }
  return !!r.nativePid && processGone(r.nativePid) && (!r.pid || processGone(r.pid));
}

export async function supervise(r, job, { root, s, env, recover }) {
  const path = join(r.dir, 'run.json');
  const stop = () => {
    job.stopping = atomicJSON(join(r.dir, 'stop.json'), { reason: job.controller.signal.reason });
  };
  job.controller.signal.addEventListener('abort', stop, { once: true });
  if (job.controller.signal.aborted) stop();
  let child,
    exit = false;
  if (!recover) {
    child = spawn(process.execPath, [file, root, path, r.worker], {
      cwd: r.dir,
      env: executionEnvironment(r.connection, env),
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      detached: true,
    });
    child.once('error', () => {
      exit = true;
    });
    child.once('exit', () => {
      exit = true;
    });
    // A crash before the durable PID write can never authorize a native turn.
    try {
      if (!child.pid) throw Error('worker unavailable');
      // Register the child from the host before granting permission. The
      // worker's restricted execution environment need not run PowerShell.
      const start = platform.processStartAsync
        ? await platform.processStartAsync(child.pid)
        : platform.processStart(child.pid);
      if (exit || !child.connected) throw Error('worker unavailable');
      r.pid = child.pid;
      r.processStart = start;
      await atomicJSON(path, r);
      await new Promise((resolve, reject) => child.send(r.worker, (e) => (e ? reject(e) : resolve())));
    } finally {
      if (child.connected) child.disconnect();
      child.unref();
    }
  }
  const command = async (type, data, question) => {
    const id = randomUUID();
    await atomicJSON(join(r.dir, 'command.json'), {
      id,
      worker: r.worker,
      type,
      data,
      question,
      correction: r.correction,
    });
    for (let n = 0; n < 160 && !r.finishedAt; n++) {
      await delay(100);
      if (r.ackId === id) {
        await rm(join(r.dir, 'command.json'), { force: true });
        requireAI(!r.commandError, 'AI_AGENT_STALE', '指令已经失效。');
        return;
      }
    }
    throw fail('AI_AGENT_UNKNOWN', '指令未能确认，请核对时间线。');
  };
  job.native = { steer: (text) => command('steer', text) };
  job.answer = (data, question) => command('answer', data, question);
  let dead = 0,
    stamp,
    verified = false;
  while (!job.detached) {
    const info = await stat(path);
    const revision = info.ino + '-' + info.mtimeMs;
    const fresh = stamp === revision ? r : await readJSON(path);
    stamp = revision;
    if (!child && !verified && fresh.pid && fresh.processStart) {
      verified = liveIdentity(fresh);
      if (!verified) exit = true;
    }
    requireAI(fresh.worker === r.worker && fresh.runId === r.runId, 'AI_AGENT_UNKNOWN', '执行身份已变化。');
    Object.assign(r, fresh);
    if (!fresh.question) delete r.question;
    if (fresh.finishedAt) {
      Object.assign(s, await readJSON(join(dirname(r.dir), 'session.json')));
      return;
    }
    if (job.controller.signal.aborted) r.status = 'cancelling';
    if (exit || (!child && (!fresh.pid || !alive(fresh.pid)))) {
      if (++dead > 10) {
        r.closed = workerStopped(fresh);
        throw fail('AI_AGENT_UNKNOWN', '执行进程已退出。');
      }
    } else dead = 0;
    await delay(150);
  }
}
