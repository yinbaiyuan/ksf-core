// KSFAssistant draft-thread sequence; MIT attribution in NOTICE.md.
import { spawn, execFile } from 'node:child_process';
import { access } from 'node:fs/promises';
import { constants, realpathSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { failure, parse, stringify } from './protocol.js';
import { workbenchPermissions } from './permissions.js';
import { platform,requirePlatformCapability } from '../platform/index.js';

export const codexHome = () => process.env.CODEX_HOME || join(homedir(), '.codex');
export async function locateCLI() {
  requirePlatformCapability('desktop');
  const candidates = [process.env.KSF_CODEX_DESKTOP_CLI, ...platform.desktopCandidates()].filter(Boolean);
  for (const file of candidates) { try { await access(file, constants.X_OK); return file; } catch {} }
  throw failure('CODEX_CLI_MISSING', '未找到 Codex Desktop 随包 CLI。');
}
export class AppServer {
  constructor(executable, cwd, {codexDirectory = codexHome(), env = process.env, onMessage, args = []} = {}) { this.env=env; this.onMessage=onMessage; this.args=args; this.executable = executable; this.cwd = cwd; this.codexDirectory = codexDirectory; this.pending = new Map(); this.next = 0; }
  async start() {
    if (this.child) return;
    const env = { ...this.env, CODEX_HOME: this.codexDirectory };
    // A Web host started from a Codex terminal must not lend its parent chat's
    // native identity to another App Server process.
    delete env.CODEX_THREAD_ID; delete env.CODEX_TURN_ID;
    const child = spawn(this.executable, [...this.args, 'app-server', '--listen', 'stdio://'], { cwd: this.cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    this.child = child; child.stderr.resume();
    this.exited = new Promise(resolve => child.once('close', resolve));
    const fail = () => { for (const p of this.pending.values()) p.reject(failure('CODEX_APP_SERVER', 'Codex App Server 已退出。')); this.pending.clear(); };
    child.once('error', fail); child.once('close', fail); child.stdin.on('error', fail);
    const lines = createInterface({ input: child.stdout });
    lines.on('line', line => {
      let value; try { value = parse(line); } catch { return; }
      if (value.method) { this.onMessage?.(value); return; }
      const p = this.pending.get(value.id); if (!p) return;
      this.pending.delete(value.id); value.error ? p.reject(failure('CODEX_APP_SERVER', value.error.message)) : p.resolve(value.result);
    });
    this.info = await this.call('initialize', { clientInfo: { name: 'ksf_workbench', title: 'KSF 工作台', version: '0.1.0' }, capabilities: { experimentalApi: true } });
    child.stdin.write(stringify({ method: 'initialized', params: {} }) + '\n');
  }
  call(method, params) {
    const id = ++this.next;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(failure('CODEX_APP_SERVER_TIMEOUT', 'App Server 请求超时。')); }, 15000);
      const done = fn => value => { clearTimeout(timer); fn(value); };
      this.pending.set(id, { resolve: done(resolve), reject: done(reject) });
      this.child.stdin.write(stringify({ id, method, params }) + '\n', error => { if (error) { this.pending.delete(id); clearTimeout(timer); reject(error); } });
    });
  }
  async close() {
    if (!this.child) return;
    const child = this.child; this.child = null;
    child.stdin.end();
    // Let the native writer flush and exit on EOF before terminating it.
    // Windows has no POSIX SIGTERM handler; immediate termination loses flushes.
    const terminate = setTimeout(() => child.kill('SIGTERM'), 250);
    const force = setTimeout(() => child.kill('SIGKILL'), 4000);
    try { await this.exited; } finally { clearTimeout(terminate); clearTimeout(force); }
  }
}
export async function desktopProjectForRoot(server, root) {
  const canonical = path => { try { return realpathSync(path); } catch { return null; } };
  const expectedRoot = canonical(root);
  if (!expectedRoot) throw failure('CODEX_PROJECT_REQUIRED', '当前 KSF 项目目录不可读取。');
  const projects = []; let cursor;
  for (let page = 0; page < 100; page++) {
    const result = await server.call('project/list', { limit: 100, ...(cursor ? {cursor} : {}) });
    if (!Array.isArray(result.data)) throw failure('CODEX_PROJECT_UNAVAILABLE', 'Codex 未返回可核验的项目目录，未创建普通对话。');
    projects.push(...result.data); cursor = result.nextCursor;
    if (!cursor) break;
    if (page === 99) throw failure('CODEX_PROJECT_UNAVAILABLE', 'Codex 项目目录未完整读取，未创建对话。');
  }
  const matched = projects.filter(p => typeof p.id === 'string' && p.roots?.some(r => typeof r.path === 'string' && canonical(r.path) === expectedRoot));
  if (matched.length !== 1) throw failure(matched.length ? 'CODEX_PROJECT_AMBIGUOUS' : 'CODEX_PROJECT_REQUIRED', matched.length ? '当前 KSF 目录对应多个 Codex 项目，请明确项目根后重试。' : '请先在 Codex 添加当前 KSF 目录为项目；不会创建到普通对话。');
  return {id:matched[0].id,name:matched[0].name};
}
async function checkedPermissions(server, root, execution) {
  const permissions = execution ? {id:execution.permissionProfile} : workbenchPermissions(root);
  if (!permissions) return null;
  let cursor, found = false;
  for (let page = 0; page < 8; page++) {
    const profiles = await server.call('permissionProfile/list', {cwd:execution?.workingDirectory??root, ...(cursor?{cursor}:{})});
    found = profiles.data?.some(p=>p.id===permissions.id&&p.allowed===true); cursor=profiles.nextCursor;
    if (found||!cursor) break;
  }
  if (!found) throw failure('CODEX_PERMISSIONS_UNAVAILABLE', '当前 Codex 不允许使用已选择的 KSF 聊天状态权限。');
  return permissions;
}
export async function checkQueuedDesktop({root, executable, codexDirectory = codexHome()}) {
  const server = new AppServer(executable??await locateCLI(), root, {codexDirectory});
  try {
    await server.start();
    // The bundled CLI and Desktop ship together. Require the generation with
    // durable thread queues and the threads/wake URI, rather than guessing a
    // replacement socket or borrowing the parent chat's tool connection.
    const version=/^(?:Codex Desktop|ksf_workbench)\/(\d+)\.(\d+)\.(\d+)/.exec(server.info?.userAgent??'');
    if (!version || !(Number(version[1])>0 || Number(version[2])>=149)) throw failure('CODEX_INCOMPATIBLE','当前 Codex 不支持桌面队列交接，请更新客户端。');
    if (realpathSync(server.info.codexHome)!==realpathSync(codexDirectory)) throw failure('CODEX_HOME_MISMATCH','Codex 返回的用户目录与当前配置不一致。');
    await desktopProjectForRoot(server,root); await checkedPermissions(server,root);
    return {transport:'desktop-queue',intent:'create'};
  } finally { await server.close(); }
}
export async function createDraft({ root, name, onCreated, executable, execution, submission, onQueueing, onQueued }) {
  const server = new AppServer(executable ?? await locateCLI(), execution?.workingDirectory??root);
  let threadId;
  try {
    await server.start();
    const permissions = await checkedPermissions(server,root,execution);
    const desktopProject = await desktopProjectForRoot(server, root);
    const started = await server.call('thread/start', { cwd: execution?.workingDirectory??root, ...(execution?{runtimeWorkspaceRoots:execution.workspaceRoots,approvalPolicy:'never'}:{}),projectId: desktopProject.id, serviceName: 'ksf_workbench', ...(permissions ? { permissions: permissions.id } : {}) });
    threadId = started.thread?.id;
    if (!/^[a-zA-Z0-9_-]{8,128}$/.test(threadId ?? '')) throw failure('CODEX_PROTOCOL', 'App Server 未返回有效线程。');
    await onCreated?.(threadId, { permissionProfile: started.activePermissionProfile?.id ?? null, desktopProjectId: desktopProject.id });
    if (started.thread?.projectId !== desktopProject.id) throw failure('CODEX_PROJECT_MISMATCH', '原生线程没有归入当前 KSF 的 Codex 项目，未投递首句。');
    if (permissions && started.activePermissionProfile?.id !== permissions.id) throw failure('CODEX_PERMISSIONS_MISMATCH', '原生线程没有采用所选 KSF 聊天状态权限，未投递首句。');
    await server.call('thread/name/set', { threadId, name });
    if (!submission) await server.call('thread/inject_items', { threadId, items: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: JSON.stringify({ taskName: name, workingDirectory: execution?.workingDirectory??root }) }] }] });
  } finally { await server.close(); } // A second writer must never race Desktop's resume.
  if (submission) {
    // Queue only after the creator has released the thread. Adding to a loaded
    // idle thread starts a turn in that process; closing it would abort the
    // first turn before Desktop can take ownership. This second process never
    // starts or resumes a thread, so it only persists the queued submission.
    const queueServer=new AppServer(executable??await locateCLI(),execution?.workingDirectory??root);
    try {
      await queueServer.start();
      await onQueueing?.(threadId);
      const result=await queueServer.call('thread/queue/add',{threadId,clientUserMessageId:submission.id,input:[{type:'text',text:submission.text,text_elements:[]}]});
      const queued=result.queuedSubmission;
      if (!queued?.id || queued.clientUserMessageId!==submission.id || queued.input?.length!==1 || queued.input[0].type!=='text' || queued.input[0].text!==submission.text) throw failure('CODEX_QUEUE_MISMATCH','Codex 队列回执与原请求不一致，请核对原对话。',true);
      await onQueued?.(queued.id);
    } finally {await queueServer.close();}
  }
  return threadId;
}
export async function readQueuedDesktop({root,executable,threadId}) {
  const server=new AppServer(executable??await locateCLI(),root);
  try {await server.start();const {thread}=await server.call('thread/read',{threadId,includeTurns:true});const queued=await server.call('thread/queue/list',{threadId,limit:100});return {thread,queued:queued.data??[]};}
  finally {await server.close();}
}
export async function openDesktop(threadId, {wake=false}={}) {
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(threadId)) throw failure('CODEX_THREAD_INVALID', '线程标识无效。');
  const launch=uri=>{const command=platform.openURI(uri);return new Promise((resolve,reject)=>execFile(command.executable,command.args,{timeout:10000,windowsHide:true},error=>error?reject(failure('CODEX_OPEN_FAILED','无法在 Desktop 打开聊天。')):resolve()));};
  if(wake)await launch(`codex://threads/wake/${threadId}`);
  await launch(`codex://threads/${threadId}`);
}
