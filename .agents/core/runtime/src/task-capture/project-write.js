import { hostIdentity, sessionKey } from '../routing/storage.js';
import { isToken } from '../routing/schema.js';
import { CURRENT_WORK_KEY, location, snapshot } from '../chat-state/storage.js';
import { canRecordWorkChange } from './route-facts.js';
import { inputScope } from './input-scope.js';
import { locked, readTurn, turnPath, writeJSON } from './storage.js';
import { projectTask } from './project-task.js';
import { digest } from '../projects/governance/model.js';
import { resourceOwner } from '../projects/governance/layout.js';

export const allowed = t => t?.policy === 'capture' && !t.capturePolicyHeld &&
  !t.chatPolicyHeld && !t.chatPaused && !t.explicitExcluded && !t.interrupted && t.status !== 'excluded';

export function belongsToTask(path, task) {
  return path === task.path || (!path.endsWith('/灵感闪现.md') &&
    resourceOwner(path, candidate => candidate === task.path) === task.path);
}

export function proof(chatId, turnId, { operationId, task, scope }) {
  return digest({ chatId, turnId, operationId, task, scope });
}

// A provenance failure cannot cancel an authorized document edit. Never
// borrow a chat, task or input boundary from the caller's project payload.
export function prepareWriteLink(root, name, turnId, operationId, files, env) {
  try {
    const chatId = sessionKey(root, hostIdentity(undefined, env));
    if (!chatId || !isToken(turnId) || !canRecordWorkChange(root, chatId, turnId)) return;
    const turn = readTurn(root, chatId, turnId);
    if (!allowed(turn) || !turn.policyEvidence?.inputs.length) return;
    const binding = snapshot(root, location(chatId), 'scope', chatId);
    const work = binding.document?.values[CURRENT_WORK_KEY];
    const target = work?.ownership?.target;
    if (work?.status !== 'active' || target?.kind !== 'project' || target.name !== name) return;
    const task = projectTask(root, target, work.taskRef);
    if (!task || !files.some(file => belongsToTask(file.path, task))) return;
    const entry = { operationId, task, scope: inputScope(turn.policyEvidence.inputs) };
    return { chatId, turnId, binding: binding.etag, entry, key: proof(chatId, turnId, entry) };
  } catch { return undefined; }
}

// Only index an already committed operation. A lost index entry means
// unknown evidence, never a reason to perform the business operation again.
export function finishWriteLink(root, link, files) {
  const unavailable = { state: 'unknown' };
  if (!link) return unavailable;
  const { chatId, turnId, entry } = link;
  try {
    return locked(root, chatId, () => {
      const turn = readTurn(root, chatId, turnId);
      if (!allowed(turn) || !canRecordWorkChange(root, chatId, turnId) ||
          snapshot(root, location(chatId), 'scope', chatId).etag !== link.binding) return unavailable;
      const facts = turn.routeFacts;
      const writes = facts.writes ?? [];
      if (writes.length >= 256 || writes.some(w => w.operationId === entry.operationId)) return unavailable;
      facts.writes = [...writes, entry];
      turn.revision++; turn.updatedAt = new Date().toISOString();
      writeJSON(root, turnPath(chatId, turnId), turn);
      return { state: 'linked', ...entry, files: files.filter(f => belongsToTask(f.path, entry.task))
        .map(({ path, beforeHash, afterHash }) => ({ path, beforeHash, afterHash })) };
    });
  } catch { return unavailable; }
}
