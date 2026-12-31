// Read the verified article lead from the instance root. Immediate requests are handled separately.
import { basename, posix, resolve } from 'node:path';
import { document, snapshot } from '../../../../runtime/src/projects/governance/model.js';
import { contextCode, documentKind } from '../../../../runtime/src/projects/governance/layout.js';
import { projectTask } from '../../../../runtime/src/task-capture/project-task.js';

function articleLead(body) {
  // Select a complete paragraph, never a prefix measured in characters or lines.
  const lines = body.trim().split(/\r?\n/);
  let start = 0;
  if (/^#\s/.test(lines[0])) start++;
  while (start < lines.length && (!lines[start].trim() || /^>/.test(lines[start]))) start++;
  let end = start;
  while (end < lines.length && lines[end].trim()) end++;
  const paragraph = lines.slice(start,end);
  if (!paragraph.length || paragraph.some(line => /^\s*(?:#{1,6}\s|[>|]|```|~~~|[-+*]\s|\d+[.)]\s)|\]\(/.test(line))) {
    throw Error('正文没有可独立使用的导语。固定格式原件请直接核对判断和入口。');
  }
  return paragraph.join('\n').trim();
}

export function prepareReply(root, task, file, ...extra) {
  if (extra.length) throw Error('只需要任务和正文路径。判断直接来自正文导语。');
  if (documentKind(task) !== 'task' || !file || file !== basename(file) ||
      !contextCode('task', file) || !file.endsWith('.md')) {
    throw Error('请传入当前任务主文的实例相对路径和同目录编号正文文件名。');
  }
  const ref = projectTask(root, {scope:'current', name:task.split('/')[1]}, task);
  if (!ref) throw Error('未能核实项目与任务索引，请重新定位原件。');
  const owner = document(root, task, snapshot(root, task).bytes);
  const path = posix.dirname(task) + '/' + file;
  if (owner.metadata.id !== ref.taskId || !owner.metadata.context_refs?.some(c => c.path === path)) {
    throw Error('请核实当前任务的正文入口和实际版本。');
  }
  const bytes = snapshot(root, path).bytes;
  const article = document(root, path, bytes);
  if (!article.body.trim()) throw Error('正文为空，需先补齐。');
  const label = file.slice(0,-3).replace(/[\\[\]]/g, '\\$&');
  const href = resolve(root,path).replaceAll('\\','/').replace(/[\s%#()?<>]/g, encode);
  const message = [articleLead(article.body), '['+label+']('+href+')'].join('  \n');
  return {message, digest:article.etag};
}

function encode(ch) {
  return ch === '(' ? '%28' : ch === ')' ? '%29' : encodeURIComponent(ch);
}

if (import.meta.main) {
  try {
    const {message, digest} = prepareReply(process.cwd(), ...process.argv.slice(2));
    console.error('正文 SHA-256',digest);
    console.log(message);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
