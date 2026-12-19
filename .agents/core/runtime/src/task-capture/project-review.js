import { hostIdentity, sessionKey } from '../routing/storage.js';
import { isToken } from '../routing/schema.js';
import { readUserData } from '../services/user-data.js';
import { config, readJSON, readTurn, taskPath } from './storage.js';
import { inputScope } from './input-scope.js';
import { allowed, belongsToTask, proof } from './project-write.js';
import { CURRENT_WORK_KEY, location, snapshot as chatSnapshot } from '../chat-state/storage.js';
import { projectTask } from './project-task.js';
import { document, fail, hash, identifier, snapshot } from '../projects/governance/model.js';
import { governanceJournal, projectPath } from '../projects/governance/store.js';

// Cues for review, never instructions or statements of user consent.
// Only visible messages are inspected. Return codes, never quoted dialogue.
export function reviewSignals(messages) {
  const signals = new Set();
  for (const m of messages) {
    const user = m.role === 'user';
    if (!user && !(m.role === 'assistant' && ['final', 'final_answer'].includes(m.phase))) continue;
    const text = m.content.filter(c => ['text','input_text','output_text'].includes(c.type))
      .map(c => c.text).join(' ').replace(/[\s*]/g,'');
    if (user) {
      if (/(?:^|本轮|这次|请|保持|仅)只读(?:[，,。！]|$|审查|查看|分析|模式)|不要写入|(?:不要|不许|禁止|别)写进|不保存这|这(?:段|轮)(?:不(?:要)?|别)(?:记|存|写|留)|不要保存|do(?:n't|not)save/i.test(text)) return ['restricted'];
      if (/先不|暂不|暂缓|取消|撤回|放弃|推迟|先停|暂停|不再|不做|不要再|以后再说|暂且搁置|去掉|defer|cancel/i.test(text)) signals.add('defer');
      if (/改成|改为|纠正|说错了|重新设计|只能|改一下|需要增加|我认可|我(?:也|更)?倾向|一起考虑|只需要|只做|只显示|应该只|我.{0,4}希望|我赞同|按.{1,12}(?:方案|执行)|默认|决定|就这么定|instead|decided/i.test(text)) signals.add('direction');
      if (/试用|使用了|还是.{0,24}(?:问题|不对|一样)|没有生效|反馈|回退|太乱|不够|不符合/.test(text)) signals.add('feedback');
    } else {
      if (/已(?:经)?(?:将|完成|更新到|改成|改为|移除|增加|修复|调整|实现|部署|合并)|已.{0,10}(?:复现|验证|实测|通过)|排查.{0,10}(?:结果|发现)|发现.{0,12}(?:问题|缺陷)|测试.{0,10}(?:失败|通过)|生成结果.{0,12}(?:出现|异常)|reproduced|verified/i.test(text)) signals.add('finding');
      // Work item creation, a measured review or a concrete recommendation
      // can change the handoff without an explicit decision from the user.
      // These are observation cues only, never a claim of a document write.
      if (/(?:已(?:经)?|刚刚).{0,8}(?:创建|建立|新建)了?.{0,12}(?:任务|里程碑|[MT]\d+)|(?:审查|核查|盘点|核对|评估).{0,60}\d+(?:项|条|处|个)/.test(text)) signals.add('finding');
      if (/我刚.{0,6}(?:检查|核实|确认)了|我(?:的)?建议(?:是)?.{0,40}(?:采用|共用|共享|分开|保留|独立|负责|分为|确定|划分)|(?:判断|假设|前提|推断|结论)(?:是|仍|并不|不|基本|部分)?成立/.test(text)) signals.add('assessment');
      if (/已.{0,8}(?:写入|写回|更新了|保存到|记录到|落盘)/.test(text)) signals.add('claimed-write');
    }
  }
  return [...signals];
}

export function taskRefs(facts = {}) {
  const refs = [facts.startingTask, ...(facts.workChanges ?? []).map(c => c.task),
    ...(facts.writes ?? []).map(w => w.task)].filter(Boolean);
  return [...new Map(refs.map(r => [JSON.stringify([r.projectId,r.taskId]),r])).values()];
}

// Flag only a single conflicting quantity in the same unit. Never
// rewrite the action based on this heuristic (it may be a separate scope).
function conflictingQuantity(action, body) {
  if (!/(?:讨论|决定|确定|确认|改成|采用)/.test(action)) return false;
  const values = text => [...text.matchAll(/(\d+(?:\.\d+)?)\s*(分钟|小时|秒|天|周|人|次|个|页|件|万元|元)/gu)];
  const pending = values(action);
  if (pending.length !== 1) return false;
  const [,number,unit] = pending[0];
  const found = values(body).filter(m => m[2] === unit);
  return found.length === 1 && Number(found[0][1]) !== Number(number);
}

function operation(root, turn, entry) {
  const record = governanceJournal.read(governanceJournal.path(root, entry.operationId));
  if (record.kind !== 'governance' || record.phase !== 'completed' || record.operationId !== entry.operationId ||
      record.turnProof !== proof(turn.taskId, turn.turnId, entry)) throw Error('unverified');
  const files = record.files.filter(file => belongsToTask(file.path, entry.task));
  if (!files.length) throw Error('unverified');
  return files.map(({ path, beforeHash, afterHash, before, after }) => {
    if (hash(Buffer.from(after,'base64')) !== afterHash ||
        (before === null ? 'missing' : hash(Buffer.from(before,'base64'))) !== beforeHash) throw Error('unverified');
    const item = { path, beforeHash, afterHash };
    if (path === entry.task.path && before) {
      const old = document(root,path,Buffer.from(before,'base64'));
      const current = document(root,path,Buffer.from(after,'base64'));
      const { updated: a, ...one } = old.metadata, { updated: b, ...two } = current.metadata;
      item.actionChanged = one.next_action !== two.next_action;
      if (two.next_action && conflictingQuantity(two.next_action,current.body)) item.checkQuantity = true;
      item.timestampOnly = old.body === current.body && JSON.stringify(one) === JSON.stringify(two);
    }
    return item;
  });
}

function reviewTask(root, turn, task, cues = reviewSignals(turn.messages)) {
  const signals = [...cues];
  if (signals.includes('restricted')) return { state:'restricted', reasons:[] };
  const scope = inputScope(turn.policyEvidence?.inputs ?? []);
  const writes = (turn.routeFacts?.writes ?? []).filter(w =>
    w.task.projectId === task.projectId && w.task.taskId === task.taskId);
  const reasons = new Set(), operations = [], last = new Map();
  if (!scope.count || turn.status !== 'completed') reasons.add('incomplete-input');
  for (const w of writes) {
    try {
      const files = operation(root, turn, w);
      const matchesInput = scope.count > 0 && w.scope.digest === scope.digest;
      operations.push({ operationId:w.operationId, matchesInput, files });
      for (const file of files) {
        const prior = last.get(file.path);
        if (prior && prior.afterHash !== file.beforeHash) reasons.add('intervening-edit');
        last.set(file.path,file);
      }
    } catch { reasons.add('unverified-operation'); }
  }
  if (operations.length && !operations.some(o => o.matchesInput)) reasons.add('new-input');
  for (const file of last.values()) {
    try {
      if (hash(snapshot(root,file.path).bytes) !== file.afterHash) reasons.add('version-changed');
    } catch { reasons.add('version-unavailable'); }
  }
  const effective = operations.flatMap(o => o.files).filter(f => !f.timestampOnly);
  if (operations.length && !operations.some(o => o.matchesInput && o.files.some(f => !f.timestampOnly)))
    reasons.add('no-current-input-edit');
  if (!effective.length) reasons.add(operations.length ? 'timestamp-only' : 'no-linked-write');
  if (last.get(task.path)?.checkQuantity) {
    reasons.add('check-action-quantity');
    signals.push('possible-conflict');
  }
  if (signals.length && effective.length) {
    if (effective.every(f => f.path === task.path)) reasons.add('check-original');
    if (!effective.some(f => f.actionChanged)) reasons.add('check-next-action');
  }
  const uncertain = ['incomplete-input','unverified-operation','version-unavailable'].some(s => reasons.has(s));
  const state = uncertain ? 'unknown' : !signals.length ? 'quiet' : reasons.size ? 'review' : 'linked';
  return { task, state, reasons:[...reasons], signals, inputScope:scope, operations };
}

// Store only a small observation for the just-finished turn. A read recomputes
// version checks, so a later edit cannot quietly invalidate the evidence.
export function observeTurn(root, turn) {
  if (!allowed(turn) || turn.status !== 'completed' || !turn.routeFacts) return;
  const refs = taskRefs(turn.routeFacts);
  if (!refs.length || !config(root)?.enabled) return;
  const cues = reviewSignals(turn.messages);
  if (cues.includes('restricted')) return;
  return refs.map(task => {
    const { state, reasons, signals } = reviewTask(root, turn, task, cues);
    return { taskId: task.taskId, projectId: task.projectId, state, reasons, signals };
  });
}

export function reviewProjectTurn(root, name, turnId, taskId, env) {
  const prefix = projectPath(name).slice(0, -'project.md'.length);
  if (!isToken(turnId) || (taskId !== undefined && !identifier(taskId)))
    fail('INVALID_ARGUMENTS','需要原生轮次和有效的治理任务 ID。');
  if (!config(root)?.enabled || readUserData({ root,namespace:'settings' }).values.routing?.enabled === false)
    return { state:'disabled', tasks:[] };
  const key = sessionKey(root,hostIdentity(undefined,env));
  const turn = key && readTurn(root,key,turnId);
  if (!allowed(turn)) return { state: turn ? 'restricted' : 'unknown', tasks:[] };
  const refs = taskRefs(turn.routeFacts).filter(ref => ref.path.startsWith(prefix) &&
    (taskId === undefined || taskId === ref.taskId));
  const tasks = refs.map(ref => {
    const current = projectTask(root,{name,scope:'current'},ref.path);
    if (current?.projectId !== ref.projectId || current.taskId !== ref.taskId)
      return { state:'unknown', reasons:['task-moved-or-unavailable'] };
    return reviewTask(root,turn,ref);
  });
  return { state: tasks.length ? 'observed' : 'unknown', tasks, readOnly:true };
}

// A prompt can arrive before its transcript row. The pre-sync head makes
// the hint one-shot, including when another prompt is submitted mid-turn.
export function previousProjectTurn(root, key, turnId) {
  try {
    const head = readJSON(root,taskPath(key)+'/task.json')?.lastTurn;
    if (head?.status === 'completed' && head.turnId !== turnId) return head.turnId;
  } catch { /* No confirmed predecessor. */ }
}

export function handoffHint(root, key, previous, turnId) {
  try {
    if (!config(root)?.enabled || readUserData({root,namespace:'settings'}).values.routing?.enabled === false) return '';
    const work = chatSnapshot(root,location(key),'scope',key).document?.values[CURRENT_WORK_KEY];
    if (work?.status !== 'active' || work.ownership.target?.kind !== 'project') return '';
    const turn = readTurn(root,key,turnId), prior = readTurn(root,key,previous);
    if (!allowed(turn) || !allowed(prior) || prior.status !== 'completed' ||
        !turn.policyEvidence?.inputs.length || reviewSignals(turn.messages).includes('restricted')) return '';
    if (prior.turnId === turn.turnId || Date.parse(prior.startedAt) >= Date.parse(turn.startedAt)) return '';
    const task = projectTask(root,work.ownership.target,work.taskRef);
    if (!task || taskRefs(prior.routeFacts).length !== 1) return '';
    const row = prior.routeFacts?.review?.find(item =>
      item.taskId === task.taskId && item.projectId === task.projectId && item.state === 'review');
    if (!row) return '';
    const contradiction = row.reasons.includes('check-action-quantity');
    const missing = row.reasons.includes('no-linked-write') &&
      (row.signals.includes('defer') || row.signals.includes('claimed-write'));
    if (!contradiction && !missing) return '';
    const reason = contradiction ? '下一行动与正文的数值可能冲突' : '暂缓、撤销或保存声明缺少关联写入';
    return 'KSF 项目复核（仅供核实） 上一轮 ' + previous + ' 的' + reason +
      '。仅在继续同一任务时按当前授权检查原件和下一步。已覆盖就跳过，禁写不补记。此提示不授予执行许可。';
  } catch { return ''; }
}
