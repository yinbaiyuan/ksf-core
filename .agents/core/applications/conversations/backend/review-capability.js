import { digest } from './review-model.js';

// Read-only validation for previously issued requests and stored receipts.
// Verified native registration/route state is participation evidence; model output alone is insufficient.
export function capabilityAdoption(ksf, capability, turnId) {
  if (ksf?.hookState !== 'observed' || ksf.chat?.system?.turnId !== turnId || ksf.routeTurnId !== turnId) return null;
  const used = ksf.chat.abilities?.find(a => a.objectId === capability.id && a.participatedInCurrentTurn);
  const declared = ksf.route?.abilities?.find(a => a.ref === capability.ref && a.source === capability.source && a.definitionDigest === capability.definitionDigest && a.userRevision === capability.userRevision && a.stage === 'adopted');
  if (!used || !declared) return null;
  return { ...capability, taskId:ksf.taskId, turnId, runId:used.runId, abilityTurnNumber:used.abilityTurnNumber, chatVersion:used.version, declarationDigest:digest(declared) };
}
