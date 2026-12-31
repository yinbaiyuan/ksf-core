import { isAbsolute, join,resolve } from 'node:path';
import {readConfigFile,expectConfig,publishConfigFile,canonical} from '../configuration/storage.js';
import { atomicJSON, readJSON } from './store.js';
import { reasoningEfforts, exact, identifier, profileIdentifier, integer, requireAI, fail, clone } from './schema.js';

// Keep suspended routes intact on disk. Both the settings service and the
// scheduler must use the same projection, including profiles with opaque IDs.
export function suspendedRoute(item) {
  return [item?.id, item?.executorId, item?.protocolId, item?.model, item?.credentialRef, item?.baseURL]
    .some(value => typeof value === 'string' && /deep[-_ ]?seek/i.test(value));
}

export function visibleItems(items, connections = []) {
  const hidden = new Set(connections.filter(suspendedRoute).map(c => c.id));
  return items.filter(item => !suspendedRoute(item) && !hidden.has(item?.executorId));
}

// Validate the visible edit against reserved IDs before both preview and commit.
export function retainedItems(raw, routes, items) {
  const visible = new Set(visibleItems(raw, routes));
  const reserved = raw.filter(item => !visible.has(item));
  requireAI(items.length + reserved.length <= 64 && visibleItems(items, routes).length === items.length &&
    !items.some(item => reserved.some(old => old.id === item.id)), 'AI_REQUEST_INVALID', '配置标识不可用或数量超过限制。');
  return reserved;
}

async function storedConfig(home, kind) {
  const config = await readJSON(join(home, kind + '.json'), { schemaVersion: 1, revision: 0, items: [] });
  requireAI(config.schemaVersion === 1 && Number.isSafeInteger(config.revision) && Array.isArray(config.items), 'AI_STORAGE_VERSION', 'AI 配置版本未知或损坏。');
  return config;
}
export async function readConfig(home, kind) {
  const config = await storedConfig(home, kind);
  const connections = kind === 'profiles' ? (await storedConfig(home, 'connections')).items : [];
  return {...config, items: visibleItems(config.items, connections)};
}

export function connectionContract(item) {
  exact(item, ['id', 'kind', 'enabled', 'protocolId', 'baseURL', 'credentialRef', 'concurrency', 'executablePath', 'codexHome']);
  requireAI(!suspendedRoute(item), 'AI_CAPABILITY_UNSUPPORTED', '该连接暂不可用。');
  identifier(item.id); requireAI(typeof item.enabled === 'boolean', 'AI_REQUEST_INVALID', '连接需要 enabled。');
  if(item.kind==='codex'&&item.concurrency===undefined)item={...item,concurrency:4};
  integer(item.concurrency, 1, 8);
  requireAI(['api', 'codex', 'agy'].includes(item.kind), 'AI_REQUEST_INVALID', '连接类型只支持 api/codex/agy。');
  if (item.kind === 'agy') requireAI(item.codexHome === undefined, 'AI_REQUEST_INVALID', 'agy 使用本机登录。');
  if (item.kind === 'api') {
    requireAI(['openai-responses-v1', 'openai-transcription-v1'].includes(item.protocolId), 'AI_CAPABILITY_UNSUPPORTED', '未知 API 协议。');
    let url; try { url = new URL(item.baseURL); } catch {}
    requireAI(url && url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash, 'AI_REQUEST_INVALID', 'API 地址需要不含凭据的 HTTPS 基础地址。');
    requireAI(typeof item.credentialRef === 'string' && /^env:[A-Z_][A-Z0-9_]{0,127}$/.test(item.credentialRef), 'AI_REQUEST_INVALID', '凭据需要 env:变量名 引用。');
    requireAI(item.executablePath === undefined && item.codexHome === undefined, 'AI_REQUEST_INVALID', 'API 连接不能配置 CLI 字段。');
  } else {
    requireAI(typeof item.executablePath === 'string' && isAbsolute(item.executablePath) && (!item.codexHome || isAbsolute(item.codexHome)), 'AI_REQUEST_INVALID', 'CLI 路径和认证目录需要绝对路径。');
    requireAI(item.baseURL === undefined && item.credentialRef === undefined && item.protocolId === undefined, 'AI_REQUEST_INVALID', 'CLI 使用运行账号认证目录，不使用 API 连接字段。');
  }
  return clone(item);
}
export function profileContract(item) {
  exact(item, ['id', 'executorId', 'enabled', 'model', 'timeoutMs', 'maxAttempts', 'retryDelayMs', 'maxInputBytes', 'maxOutputBytes', 'maxOutputTokens', 'reasoningEffort', 'imageTimeoutMs', 'extendedContext']);
  requireAI(!suspendedRoute(item), 'AI_CAPABILITY_UNSUPPORTED', '该模型配置暂不可用。');
  profileIdentifier(item.id); identifier(item.executorId); requireAI(typeof item.enabled === 'boolean', 'AI_REQUEST_INVALID', '配置需要 enabled。');
  requireAI(item.model === undefined || typeof item.model === 'string' && item.model.length > 0 && item.model.length <= 128, 'AI_REQUEST_INVALID', '模型名无效。');
  integer(item.timeoutMs, 1000, 3600000); integer(item.maxAttempts, 1, 5); integer(item.retryDelayMs, 0, 60000);
  integer(item.maxInputBytes, 1, 128 * 1024 * 1024); integer(item.maxOutputBytes, 1, 512 * 1024);
  if (item.maxOutputTokens !== undefined) integer(item.maxOutputTokens, 1, 128000);
  if (item.extendedContext !== undefined) requireAI(typeof item.extendedContext==='boolean','AI_REQUEST_INVALID','扩展窗口设置无效。');
  if (item.imageTimeoutMs !== undefined) integer(item.imageTimeoutMs, 1000, 3600000);
  if (item.reasoningEffort !== undefined) requireAI(reasoningEfforts.includes(item.reasoningEffort), 'AI_REQUEST_INVALID', '不支持的推理设置。');
  return clone(item);
}
export function profileIssue(profile, connection) {
  if (profile.extendedContext && (connection?.kind!=='codex'||!profile.model))
    return {code:'AI_CAPABILITY_UNSUPPORTED',message:'扩展窗口需要指定 Codex 模型。'};
  if (connection?.kind === 'agy' && (!/^gemini-[a-z0-9._-]+$/i.test(profile.model ?? '') ||
      profile.reasoningEffort !== undefined || profile.maxOutputTokens !== undefined || profile.maxAttempts !== 1))
    return {code:'AI_CAPABILITY_UNSUPPORTED',message:'agy 需要指定 Gemini 模型，使用模型自带强度，仅执行一次。'};
  if (connection && connection.kind !== 'codex' && !(connection.kind==='agy' && process.platform==='darwin') && profile.imageTimeoutMs !== undefined)
    return {code:'AI_CAPABILITY_UNSUPPORTED',message:'图片生成仅适用于本机 Codex 或 macOS agy。'};
  if (connection?.kind === 'api' && profile.reasoningEffort !== undefined &&
      !['minimal','low','medium','high'].includes(profile.reasoningEffort))
    return {code:'AI_CAPABILITY_UNSUPPORTED',message:'该推理强度仅适用于 Codex。'};
  if (connection?.kind === 'api' && profile.enabled && connection.enabled &&
      !(typeof profile.model === 'string' && profile.model.trim()))
    return {code:'AI_PROFILE_UNAVAILABLE', message:'API 执行配置 '+profile.id+' 需要明确模型。'};
  if (connection?.kind === 'codex' && profile.maxOutputTokens !== undefined)
    return {code:'AI_CAPABILITY_UNSUPPORTED', message:'Codex 不支持 maxOutputTokens。可用 maxOutputBytes 限制接收结果的字节数。'};
  return null;
}

export function checkProfileCapabilities(profile, connection, {editing=false}={}) {
  const issue=profileIssue(profile,connection);
  if (!issue) return;
  // An invalid settings draft is a definite rejection, not an uncertain write.
  const code=editing && issue.code==='AI_PROFILE_UNAVAILABLE' ? 'AI_REQUEST_INVALID' : issue.code;
  throw fail(code,issue.message);
}

export function checkProfileBindings(profiles, connections) {
  for (const profile of profiles) checkProfileCapabilities(profile, connections.find(c => c.id === profile.executorId), {editing:true});
}

export async function writeConfig(home, kind, input,options={}) {
  exact(input, ['revision', 'items']);
  const raw = await storedConfig(home, kind);
  const routes = kind === 'connections' ? raw.items : (await storedConfig(home, 'connections')).items;
  const current = {...raw, items:visibleItems(raw.items, routes)};
  const root=resolve(home,'../../..'),before=readConfigFile(root,'.agents/user-data/ai/'+kind+'.json');
  if(options.ifMatch!==undefined)expectConfig(before,options.ifMatch);
  requireAI(input.revision === current.revision, 'AI_CONFIG_CONFLICT', '配置已变化，请刷新后修改。', { status: 409 });
  requireAI(Array.isArray(input.items) && input.items.length <= 64, 'AI_REQUEST_INVALID', '配置列表过大。');
  const items = input.items.map(kind === 'connections' ? connectionContract : profileContract);
  requireAI(new Set(items.map(item => item.id)).size === items.length, 'AI_REQUEST_INVALID', '配置标识重复。');
  const reserved = retainedItems(raw.items, routes, items);
  const profiles = kind === 'profiles' ? items : (await readConfig(home, 'profiles')).items;
  const connections = kind === 'connections' ? items : (await readConfig(home, 'connections')).items;
  checkProfileBindings(profiles, connections);
  if(canonical(items)===canonical(current.items)||options.applyOnly)return current;
  const next = { schemaVersion: 1, revision: current.revision + 1, items };
  if (kind === 'connections') await options.beforePublish?.(items);
  publishConfigFile(root,before,{...next, items:[...items,...reserved]}); return next;
}
export function credential(connection, env = process.env) {
  const value = env[connection.credentialRef?.slice(4)];
  requireAI(typeof value === 'string' && value.length > 0, 'AI_AUTH_REQUIRED', '后台服务缺少连接所引用的环境凭据。');
  return value;
}
