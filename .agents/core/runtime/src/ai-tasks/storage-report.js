import { lstat, readdir, statfs } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { readJSON } from './store.js';
import { sha256, requireAI } from './schema.js';
import { cleanup } from './delivery.js';

export async function space(root) {
  const fs = await statfs(root).catch(() => null);
  return fs ? fs.bavail * fs.bsize : null;
}

// Scan only the AI store. Never return filenames, material labels or payloads.
export async function storageReport(store, now, verify, expected) {
  const reasons = new Map(),
    protectedBy = {};
  const fingerprints = new Map();
  const plan = await cleanup(store, now, true, verify, {reasons, fingerprints});
  for (const reason of reasons.values()) protectedBy[reason] = (protectedBy[reason] ?? 0) + 1;
  const eligible = new Map();
  const byApp = new Map(),
    sessions = new Map(),
    attempts = new Map(),
    candidates = [];
  for (const t of store.tasks.values()) {
    sessions.set(sha256(t.appId), t.appId);
    for (const a of t.attempts) attempts.set(a.attemptId, t.appId);
  }
  const row = (id) => {
    if (!byApp.has(id))
      byApp.set(id, {
        appId: id,
        tasks: 0,
        materials: 0,
        results: 0,
        sessions: 0,
        runtime: 0,
        other: 0,
        cleanable: 0,
      });
    return byApp.get(id);
  };
  let bytes = 0;
  async function scan(dir, kind, owner) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const name = entry.name,
        path = join(dir, name);
      if (entry.isDirectory()) {
        // Agent files have their own retention rules. Account for their bytes
        // without adding any path to the general temporary cleanup plan.
        if (kind === 'runtime' && dir === store.runtime && name === 'agents')
          await scan(path, kind);
        else if (kind === 'runtime' && dir === join(store.runtime, 'agents')) {
          const session = await readJSON(join(path, 'session.json'), null).catch(() => null);
          await scan(path, kind, session?.sessionId === name ? session.appId : '');
        } else if (kind === 'runtime' && dir.startsWith(join(store.runtime,'agents')) && owner !== undefined)
          await scan(path, kind, owner).catch(e=>{if(e.code!=='ENOENT')throw e;});
        else if (kind === 'runtime' && dir === store.runtime && name === 'execution-grants')
          await scan(path, kind, '');
        else if (kind === 'other' && ['tasks', 'results', 'materials', 'sessions'].includes(name))
          await scan(path, name);
        else if (kind === 'sessions' && owner === undefined) await scan(path, kind, sessions.get(name) ?? '');
        continue;
      }
      if (!entry.isFile()) continue;
      const info = await lstat(path).catch((e) => {
        if (e.code !== 'ENOENT') throw e;
      });
      if (!info?.isFile()) continue;
      let app = owner;
      if (kind === 'tasks' || kind === 'results') app = store.tasks.get(name.split('.')[0])?.appId;
      if (kind === 'runtime' && dir === store.runtime) app = attempts.get(name.split('.')[0]);
      if (kind === 'sessions' && !owner && name.endsWith('.json')) {
        // An app can have session files before it has submitted any task.
        const record = await readJSON(path, null).catch(() => null);
        if (typeof record?.appId === 'string' && sha256(record.appId) === basename(dir) &&
            name === record.sessionId + '.json') app = record.appId;
      }
      if (kind === 'materials' && /^[a-f0-9-]{36}\.bin(\.json)?$/.test(name)) {
        const m = await readJSON(path.endsWith('.json') ? path : path + '.json', null).catch(() => null);
        if (typeof m?.appId === 'string') app = m.appId;
      }
      const bucket = row(app ?? '');
      bucket[kind] += info.size;
      bytes += info.size;
      if (kind === 'runtime' && dir === store.runtime && fingerprints.has(name)) {
        const digest = fingerprints.get(name);
        eligible.set(name, digest);
        candidates.push([name, info.size, info.mtimeMs, digest]);
        bucket.cleanable += info.size;
      }
    }
  }
  await scan(store.home, 'other');
  await scan(store.runtime, 'runtime');
  const version = sha256(JSON.stringify(candidates.sort()));
  const total = candidates.reduce((n, x) => n + x[1], 0);
  if (expected !== undefined) {
    requireAI(expected === version && candidates.length > 0, 'AI_CLEANUP_STALE', '清理范围已变化，请重新预估。', {
      status: 409,
    });
    const result = await cleanup(store, now, false, verify, {allowed: eligible});
    return {
      removed: result.files.length,
      bytes: candidates.filter(([name]) => result.files.includes(name)).reduce((n, x) => n + x[1], 0),
    };
  }
  return {
    version,
    bytes,
    protectedBy,
    available: await space(store.home),
    apps: [...byApp.values()],
    cleanable: total,
    count: candidates.length,
    protectedCount: plan.protectedIds.length,
    incomplete: !!store.index.incomplete,
  };
}
