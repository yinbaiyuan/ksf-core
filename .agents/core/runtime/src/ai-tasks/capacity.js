import { open } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { maxPromptChars } from './executors/codex.js';

// A CLI default may change. Match only pinned model IDs in the selected login's catalog.
export async function modelCatalog(connection, env) {
  const rows = new Map();
  if (connection.kind !== 'codex') return rows;
  const home = connection.codexHome || env.CODEX_HOME || join(env.HOME || homedir(), '.codex');
  let file;
  try {
    file = await open(join(home, 'models_cache.json'), 'r');
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > 8 * 1024 * 1024) return rows;
    const { models } = JSON.parse(await file.readFile('utf8'));
    if (!Array.isArray(models)) return rows;
    for (const row of models) {
      const size = row?.context_window,
        max = row?.max_context_window,
        percent = row?.effective_context_window_percent;
      if (typeof row?.slug !== 'string' || !Number.isSafeInteger(size) || size < 1024 || size > 10000000)
        continue;
      rows.set(row.slug, {
        defaultTokens: size,
        maximumTokens: Number.isSafeInteger(max) && max >= size && max <= 10000000 ? max : size,
        percent: Number.isInteger(percent) && percent > 0 && percent <= 100 ? percent : 100,
      });
    }
  } catch {
    /* Missing metadata leaves token capacity unknown. */
  } finally {
    await file?.close().catch(() => {});
  }
  return rows;
}
// Only reuse measurements from successful isolated sessions on this binding.
function defaultKey(connection, profile) {
  return JSON.stringify(['codex-default', connection.id, profile.id]);
}
export function observedWindows(tasks, revision, profileRevision, now = Date.now()) {
  const result = new Map(), latest = new Map(), samples = new Map();
  for (const task of tasks.values()) {
    const { connection, connectionRevision, profile } = task.snapshot;
    if (connectionRevision !== revision || task.status !== 'succeeded') continue;
    const last = task.attempts.at(-1);
    const at = last?.finishedAt ?? task.timestamps.updatedAt;
    const size = last?.modelContextWindow;
    const valid = Number.isSafeInteger(size) && size >= 1024 && size <= 10000000;
    if (connection.kind === 'codex') {
      // Never pin or expand an implicit model from history. A new model without
      // usage invalidates a former measurement, even if the directory is unchanged.
      if (profile.model || !profile.id || profile.extendedContext ||
          profileRevision == null || task.snapshot.profileRevision !== profileRevision ||
          task.request?.outputSpec?.format === 'image' || typeof last?.actualModel !== 'string' ||
          !last.actualModel || last.actualModel.length > 256) continue;
      const age = now - Date.parse(at);
      if (!Number.isFinite(age) || age < 0 || age >= 86400000) continue;
      const key = defaultKey(connection, profile);
      const model = last.actualModel;
      const sample = JSON.stringify([key, model]);
      if (!latest.has(key) || latest.get(key).at < at) latest.set(key, { at, sample });
      if (valid && (!samples.has(sample) || samples.get(sample).at < at))
        samples.set(sample, { model, at, size });
      continue;
    }
    if (connection.kind !== 'agy' || last?.actualModel !== profile.model || !valid) continue;
    const key = JSON.stringify([connection.id, profile.model]);
    if (!result.has(key) || result.get(key).at < at) result.set(key, { at, size });
  }
  for (const [key, { sample }] of latest) if (samples.has(sample)) result.set(key, samples.get(sample));
  return result;
}

export function capacity(profile, connection, catalog, observed) {
  const recent = connection.kind === 'codex' && !profile.model && !profile.extendedContext
    ? observed?.get(defaultKey(connection, profile)) : null;
  const measured = connection.kind === 'agy'
    ? observed?.get(JSON.stringify([connection.id, profile.model]))?.size : recent?.size;
  const row = connection.kind === 'codex' && profile.model ? catalog.get(profile.model) : undefined;
  const selected = row ? (profile.extendedContext ? row.maximumTokens : row.defaultTokens) : null;
  const effective = selected ? Math.floor((selected * row.percent) / 100) : (measured ?? null);
  const reserve = Math.min(
    Math.ceil(profile.maxOutputBytes / 3),
    effective ? Math.floor(effective / 4) : 32768,
  );
  return {
    source: row ? 'codex-cache' : recent?.size ? 'codex-observed' : measured ? 'agy-acp' : 'unknown',
    ...(recent?.size ? { observedModel: recent.model, observedAt: recent.at } : {}),
    defaultTokens: row?.defaultTokens ?? null,
    maximumTokens: row?.maximumTokens ?? null,
    selectedTokens: selected,
    effectiveTokens: effective,
    reservedOutputTokens: reserve,
    inputBudgetTokens: effective ? effective - reserve : null,
    maxInputBytes: profile.maxInputBytes,
    ...(connection.kind === 'agy' ? { segmentBytes: 140000, maxSegments: 10 } : {}),
    maxPromptChars: connection.kind === 'codex' ? maxPromptChars : null,
  };
}
export function assess(cap, inputBytes, promptBytes, chars, images) {
  const estimatedInputTokens = Math.ceil(promptBytes / 3) + 1600 * images;
  const ratio = Math.max(
    inputBytes / cap.maxInputBytes,
    cap.maxPromptChars ? chars / cap.maxPromptChars : 0,
    cap.inputBudgetTokens ? estimatedInputTokens / cap.inputBudgetTokens : 0,
  );
  return {
    ...cap,
    inputBytes,
    estimatedInputTokens,
    remainingInputTokens:
      cap.inputBudgetTokens === null ? null : Math.max(0, cap.inputBudgetTokens - estimatedInputTokens),
    pressure: ratio >= 1 ? 'limit' : ratio >= 0.8 ? 'near' : 'normal',
  };
}
