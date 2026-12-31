import {dirname} from 'node:path';
import {decodeUtf8} from '../../metadata/errors.js';
import {contextCode} from './layout.js';
import {digest, fail, hash, identifier, object, snapshot} from './model.js';

const text = x => typeof x === 'string' && x.trim().length > 0;
const modes = ['organized', 'verbatim'];
const kinds = ['argument', 'method', 'case', 'structure', 'prompt', 'template', 'comparison', 'limit', 'user', 'original', 'other'];
const invalid = message => fail('PROJECT_COVERAGE_INPUT', message);
const issue = (message, details = {}) => ({code: 'PROJECT_COVERAGE_INCOMPLETE', message, ...details});

// Read the actual numbered documents, never a proposed body, a historical version or task.md.
// The caller supplies only the authorized source scope. Never return source or excerpt text.
export function reviewCoverage(root, task, request) {
  if (!task || task.metadata.kind !== 'task' || task.metadata.id !== request?.taskId ||
      !modes.includes(request.mode) || !Array.isArray(request.sources) || !request.sources.length) {
    invalid('需要当前任务 ID、organized 或 verbatim 模式及非空来源清单。');
  }
  const files = new Map(), sources = new Map(), items = [], errors = [];
  const {mode, taskId} = request;
  for (const source of request.sources) {
    if (!identifier(source?.id) || sources.has(source.id) || !text(source.text) ||
        !Array.isArray(source.units) || !source.units.length) {
      invalid('每份来源须有唯一 ID、原文及非空单元列表。');
    }
    sources.set(source.id, hash(source.text));
    // Inclusive, one-based line ends. Keep CRLF, blank lines and the final newline.
    const lines = source.text.match(/[^\n]*\n|[^\n]+$/g);
    const ids = new Set(), cursors = new Map();
    let start = 0, previousPath;
    for (const unit of source.units) {
      if (!identifier(unit?.id) || ids.has(unit.id) || !kinds.includes(unit.kind)) {
        invalid('来源内的单元需有唯一 ID 和有效类别。');
      }
      ids.add(unit.id);
      const end = unit.endLine === undefined ? lines.length : unit.endLine;
      if (!Number.isSafeInteger(end) || end <= start || end > lines.length) {
        invalid('单元末行须按原文递增并位于范围内：' + source.id + '/' + unit.id);
      }
      const original = lines.slice(start, end).join('');
      const {file, rewrite} = unit;
      if (!text(original) || !text(file) || /[\\/]/.test(file) || !contextCode('task', file) || !file.endsWith('.md')) {
        invalid('每个非空单元须指向本任务下的编号 Markdown 正文。');
      }
      const path = dirname(task.path) + '/' + file;
      const item = {source: source.id, id: unit.id, kind: unit.kind, startLine: start + 1, endLine: end, path};
      start = end;
      if (!files.has(path)) {
        const saved = snapshot(root, path, {optional: true});
        files.set(path, saved ? {body: decodeUtf8(saved.bytes, path), digest: hash(saved.bytes)} : null);
      }
      const saved = files.get(path);
      if (rewrite !== undefined && (mode === 'verbatim' || ['prompt', 'template', 'original'].includes(unit.kind))) {
        invalid('原文、提示词和模板必须逐字保留：' + source.id + '/' + unit.id);
      }
      if (rewrite !== undefined && (!object(rewrite) || !text(rewrite.excerpt))) invalid('改写须提供落盘正文中的完整对应段落。');
      const expected = rewrite === undefined ? original : rewrite.excerpt;
      const offset = mode === 'verbatim' ? cursors.get(path) ?? 0 : 0;
      // Neighbouring slices in one original block cannot silently acquire inserted text.
      const contiguous = mode === 'verbatim' && previousPath === path && cursors.has(path);
      const found = contiguous ? (saved?.body.startsWith(expected, offset) ? offset : -1)
        : saved?.body.indexOf(expected, offset) ?? -1;
      previousPath = undefined;
      if (found < 0) {
        errors.push(issue(!saved ? '缺少专题正文。' : rewrite ? '改写段落未找到。' : '原文缺失、变动或顺序不符。', item));
      } else if (rewrite && !text(rewrite.review)) {
        errors.push(issue('改写尚未逐项复核原意和适用条件。', item));
      } else {
        cursors.set(path, found + expected.length);
        previousPath = path;
        items.push({...item, match: rewrite ? 'reviewed-rewrite' : 'exact', targetOffset: found});
      }
    }
    if (start !== lines.length) errors.push(issue('来源末尾未分配去向。', {source: source.id, startLine: start + 1, endLine: lines.length}));
  }
  const retention = {mode, sources: Array.from(sources, ([id, digest]) => ({id, digest}))};
  const condition = task.metadata.criteria.find(c => c.retention);
  if (condition && digest(condition.retention) !== digest(retention)) errors.push(issue('模式或来源清单与任务登记不符。'));
  const evidence = Array.from(files, ([path, saved]) => saved && {path, digest: saved.digest}).filter(Boolean);
  return {data: {taskId, retention, items, evidence, complete: !errors.length, semanticReview: 'caller'}, errors};
}

// A preservation deliverable is checked after saving, again under the project lock.
// The transient request is not copied into task metadata or the operation journal.
export function requireCoverage(root, task, old, request, overlay) {
  const m = task.metadata;
  if (m.status !== 'completed') return;
  const previous = old?.criteria?.find(c => c.retention);
  const condition = m.criteria.find(c => c.retention);
  if (!previous && !condition) {
    if (request?.taskId === m.id) invalid('请先在完成条件登记原始材料范围。');
    return;
  }
  if (!previous || !condition || digest(previous.retention) !== digest(condition.retention)) {
    invalid('请事先登记保存范围，完成时不能同时增删或替换。');
  }
  if (old?.status === 'completed' && digest(old.verification) === digest(m.verification) &&
      digest(old.criteria) === digest(m.criteria)) return;
  const {data, errors} = reviewCoverage(root, task, request);
  if (errors.length) fail('PROJECT_COVERAGE_INCOMPLETE', '原始内容覆盖核验未通过。', {issues: errors});
  const results = m.verification.results ?? m.verification.criterion_results;
  const proof = results.find(r => r.criterion_id === condition.id).evidence;
  for (const e of data.evidence) {
    if (overlay.has(e.path) || !proof.some(p => !p.url && p.path === e.path && p.digest === e.digest)) {
      invalid('请先保存专题，再以复核后的实际版本作为本条件证据：' + e.path);
    }
  }
}
