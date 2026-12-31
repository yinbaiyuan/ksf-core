import {createLocalKeys} from './local-ai-keys.js';
import { wallpaperRequest } from './wallpaper-request.js';
import {gzip} from 'node:zlib';
import {promisify} from 'node:util';
import {abilityStorePage,abilityStoreDetail,abilityStoreVersions,previewAbilityStore,mutateAbilityStore} from './ability-store.js';
import {createCoreHost} from './core-host.js';
import {project as projectService} from './projects.js';
import {listTasks} from './tasks.js';
import {createWorkbenchGit} from './workbench-git.js';
import {createApplicationStorage} from './application-storage.js';
import {createApplicationSessions} from './application-sessions.js';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import {createCommunicationService} from '../communication/service.js';
import {createLocalControl} from '../communication/control.js';
import { createCoordinator, problem, assert } from './workbench-common.js';
import { createWorkspaceFiles } from './workspace-files.js';
import {MAX_FILE_BYTES} from './files.js';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createTaskActivitySource} from './task-activity.js';
import { createApplicationManager } from '../applications/manager.js';
import { MAX_ABILITY_BASE64 } from '../ability-store/package.js';
import { MAX_PACKAGE } from '../applications/protocol.js';
import { createWorkbenchAI } from './ai-tasks.js';
import { createCodexConversations, CONVERSATION_METHODS } from './codex-conversations.js';

const DEFAULT_JSON_LIMIT = 30 * 1024 * 1024;
const ABILITY_IMPORT_LIMIT = MAX_ABILITY_BASE64 + 1024 * 1024; // plan, roots and request metadata
async function readJSON(request, limit = DEFAULT_JSON_LIMIT) {
  assert(request.headers['content-type']?.split(';')[0] === 'application/json', 'WEB_CONTENT_TYPE', '写请求需要 application/json。', 415);
  let size = 0; const chunks = [];
  for await (const chunk of request) { size += chunk.length; assert(size <= limit, 'WEB_BODY_TOO_LARGE', '请求内容过大。', 413); chunks.push(chunk); }
  try { const input = JSON.parse(Buffer.concat(chunks).toString('utf8')); assert(input && typeof input === 'object' && !Array.isArray(input), 'WEB_BODY_INVALID', '请求需要 JSON 对象。'); return input; }
  catch (error) { if (error.code) throw error; throw problem('WEB_BODY_INVALID', '请求不是有效 JSON。'); }
}
const compressAsset=promisify(gzip);
export function createWorkbenchHTTP(root, options = {}) {
  const host=options.host??createCoreHost(root,options);
  const {files,fileService,activity,applications,ai,codexConversations,communication:communicationReady,control,configuration,git}=host;
  const localKeys=createLocalKeys(root,ai);
  // Wake authenticated visible pages. No configuration or window contents on this channel.
  const desktopWaiters=new Set();
  let desktopGeneration=0;
  const sessions=createApplicationSessions(root,{instanceId:files.instanceId});
  const token = randomBytes(32).toString('hex'), nonce = randomBytes(24).toString('base64');
  const secureEqual = value => typeof value === 'string' && value.length === token.length && timingSafeEqual(Buffer.from(value), Buffer.from(token));
  const matches = pathname => pathname.startsWith('/api/ability-store/') || (pathname==='/api/config'||pathname.startsWith('/api/config/')) || pathname.startsWith('/api/runtime/') || pathname.startsWith('/api/local/') || pathname.startsWith('/api/communication/') || pathname === '/api/clock/forecast' || pathname === '/api/work-stats' || pathname.startsWith('/api/apps/') || pathname.startsWith('/app-assets/') || pathname.startsWith('/app-store/') || pathname === '/api/workbench/session' || pathname.startsWith('/api/files/') || pathname.startsWith('/api/workspace/') || pathname === '/api/git/repositories' || pathname.startsWith('/api/git/repositories/') || pathname === '/api/git/operations' || pathname.startsWith('/api/git/operations/');
  async function handle(request, url, send, response) {
    if(url.pathname.startsWith('/v1/')){
      await localKeys.handle(request,url,send,response,readJSON);
      return true;
    }
    if (!matches(url.pathname) && !url.pathname.startsWith('/api/ai/') && !url.pathname.startsWith('/api/ui-runtime/')) return false;
    const json = (status, data) => send(status, JSON.stringify({ ok: true, data }) + '\n');
    try {
      if(url.pathname.startsWith('/api/local/'))return await control.handle(request,url,send,response,{local:true});
      if(url.pathname==='/api/work-stats')assert(['GET','HEAD'].includes(request.method),'WEB_METHOD_NOT_ALLOWED','Use GET or HEAD.',405);
      const write = request.method === 'POST';
      assert(['GET', 'HEAD', 'POST'].includes(request.method), 'WEB_METHOD_NOT_ALLOWED', '此接口只支持 GET、HEAD 或 POST。', 405);
      if (write) {
        assert(request.headers.origin, 'WEB_WRITE_FORBIDDEN', '写请求需要当前工作台的来源。', 403);
        assert(!request.headers['sec-fetch-site'] || request.headers['sec-fetch-site'] === 'same-origin', 'WEB_WRITE_FORBIDDEN', '拒绝跨站写请求。', 403);
        assert(secureEqual(request.headers['x-ksf-token']), 'WEB_SESSION_EXPIRED', '工作台会话已失效，请重新连接后保存。', 403);
      }
      if(write&&host.draining()&&!url.pathname.startsWith('/api/runtime/'))throw problem('SERVICE_STOPPING','后台正在退出，请稍后重试。',409);
      if(url.pathname.startsWith('/api/ui-runtime/')){
        const service=options.frontend;assert(service,'UI_RUNTIME_UNAVAILABLE','共享前端维护服务尚未就绪。',503);
        const operation=url.pathname.slice('/api/ui-runtime/'.length),input=write?await readJSON(request):{};
        if(operation==='status'){assert(!write,'WEB_METHOD_NOT_ALLOWED','状态只支持读取。',405);json(200,await service.status());}
        else if(operation==='recovery'){assert(!write,'WEB_METHOD_NOT_ALLOWED','恢复目录只支持读取。',405);json(200,await service.recoveryStates());}
        else if(operation==='operation'){assert(!write,'WEB_METHOD_NOT_ALLOWED','操作回执只支持读取。',405);json(200,await service.operation(url.searchParams.get('id')));}
        else if(operation==='document-session'&&!write){assert(typeof service.documentSession==='function','UI_RUNTIME_UNAVAILABLE','窗口恢复服务尚未就绪。',503);json(200,await service.documentSession({action:'read',resumeToken:url.searchParams.get('resumeToken')}));}
        else if(operation==='document-session-export'){assert(!write,'WEB_METHOD_NOT_ALLOWED','恢复记录导出只支持读取。',405);assert(typeof service.documentSession==='function','UI_RUNTIME_UNAVAILABLE','窗口恢复服务尚未就绪。',503);const file=await service.documentSession({action:'export',resumeToken:url.searchParams.get('resumeToken')});send(200,file.bytes,'application/json; charset=utf-8',{'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});}
        else{assert(write,'WEB_METHOD_NOT_ALLOWED','此维护操作需要POST。',405);
          if(operation==='preview')json(200,await service.preview(input.releaseId));
          else if(operation==='activate')json(200,await service.activate(input.releaseId,input));
          else if(operation==='stage-bundled')json(200,await service.stageBundled(input));
          else if(operation==='qualify')json(200,await service.qualify(input.releaseId,input));
          else if(operation==='boot')json(200,await service.boot(input));
          else if(operation==='recover')json(200,await service.recover(input));
          else if(operation==='client')json(200,await service.client(input));
          else if(operation==='document-session'){assert(typeof service.documentSession==='function','UI_RUNTIME_UNAVAILABLE','窗口恢复服务尚未就绪。',503);json(200,await service.documentSession(input));}
          else throw problem('WEB_NOT_FOUND','未知的前端维护操作。',404);
        }
        return true;
      }
      if(url.pathname==='/api/config'||url.pathname.startsWith('/api/config/')){
        const input=write?await readJSON(request):{};
        if(url.pathname==='/api/config'){assert(!write,'WEB_METHOD_NOT_ALLOWED','目录仅支持读取。',405);json(200,await configuration.list());}
        else if(url.pathname==='/api/config/export'){assert(write,'WEB_METHOD_NOT_ALLOWED','配置导出需要 POST。',405);json(200,await configuration.export(input));}
        else{
          const domain=decodeURIComponent(url.pathname.slice('/api/config/'.length));
          const result=write?await configuration.perform(domain,input.operation??'write',input):await configuration.read(domain);
          if(domain==='desktop'&&write&&!input.dryRun&&['write','reset'].includes(input.operation??'write')){
            desktopGeneration++;
            for(const finish of desktopWaiters)finish();
          }
          json(200,result);
        }
        return true;
      }
      if(url.pathname.startsWith('/api/ability-store/')){
        const operation=url.pathname.slice('/api/ability-store/'.length);
        if(operation==='catalog'){assert(!write,'WEB_METHOD_NOT_ALLOWED','目录仅支持读取。',405);json(200,await abilityStorePage(root,Object.fromEntries(url.searchParams)));}
        else if(operation==='versions'){assert(!write,'WEB_METHOD_NOT_ALLOWED','版本仅支持读取。',405);json(200,await abilityStoreVersions(root,Object.fromEntries(url.searchParams)));}
        else if(operation==='detail'){assert(!write,'WEB_METHOD_NOT_ALLOWED','详情仅支持读取。',405);const item=await abilityStoreDetail(root,Object.fromEntries(url.searchParams));assert(item,'ABILITY_STORE_NOT_FOUND','能力不存在。',404);json(200,item);}
        else{assert(write,'WEB_METHOD_NOT_ALLOWED','管理操作需要POST。',405);
          const limit = operation === 'preview' || operation === 'import' ? ABILITY_IMPORT_LIMIT : DEFAULT_JSON_LIMIT;
          const input = await readJSON(request, limit);
          json(200,operation==='preview'?await previewAbilityStore(root,input):await mutateAbilityStore(root,operation,input));
        }
        return true;
      }
      if(url.pathname==='/api/runtime/storage'){
        assert(write,'WEB_METHOD_NOT_ALLOWED','存储操作需要会话保护的 POST。',405);
        assert(!host.draining(),'SERVICE_STOPPING','后台正在退出，请稍后重试。',409);
        const {manageStorage}=await import('./storage-maintenance.js');
        json(200,await manageStorage(root,await readJSON(request)));
        return true;
      }
      if(url.pathname==='/api/runtime/monitor'){assert(write,'WEB_METHOD_NOT_ALLOWED','监控接口需要会话保护的 POST。',405);json(200,await host.monitor.perform(await readJSON(request)));return true;}
      if(url.pathname==='/api/runtime/desktop-watch'){
        assert(write,'WEB_METHOD_NOT_ALLOWED','请使用会话保护的 POST。',405);
        const {since}=await readJSON(request);
        assert(desktopWaiters.size<100,'DESKTOP_WATCH_LIMIT','桌面更新订阅已满。',429);
        if(since===desktopGeneration&&response&&!response.destroyed&&!host.draining()){
          await new Promise(resolve=>{
            const finish=()=>{clearTimeout(timer);desktopWaiters.delete(finish);response.off('close',finish);resolve();};
            const timer=setTimeout(finish,16000);
            desktopWaiters.add(finish);response.once('close',finish);
          });
        }
        if(!response?.destroyed)json(200,{generation:desktopGeneration});
        return true;
      }
      if(url.pathname==='/api/runtime/desktop'){
        assert(!write,'WEB_METHOD_NOT_ALLOWED','桌面状态只支持读取。',405);
        const domains=['desktop','appearance','instance'];
        // An unreadable configuration must not suppress other status updates.
        const [status,pairings,versions]=await Promise.all([
          applications.desktopStatus(),
          control.invoke('pairings').then(list=>list.filter(r=>r.direction==='incoming'&&['pending','accepting','confirming'].includes(r.status))).catch(()=>null),
          Promise.all(domains.map(async id=>[id,await configuration.read(id).then(v=>v.etag).catch(()=>null)]))
        ]);
        json(200,{...status,pairings,versions:Object.fromEntries(versions)});return true;
      }
      if(url.pathname.startsWith('/api/runtime/')){const input=write?await readJSON(request):{};if(url.pathname==='/api/runtime/apps')json(200,await applications.runtimeManage(input));else if(url.pathname==='/api/runtime/service'){const operation=input.operation??'status';assert(options.service&&['status','logs','doctor','stop','restart','autostart'].includes(operation),'SERVICE_OPERATION_INVALID','未知服务操作。');assert(write||operation==='status','WEB_METHOD_NOT_ALLOWED','管理操作需要 POST。',405);json(200,await options.service[operation](input));}else throw problem('WEB_NOT_FOUND','接口不存在。',404);return true;}
      if(url.pathname.startsWith('/api/communication/'))return await control.handle(request,url,send,response);
      const query = key => { const values = url.searchParams.getAll(key); assert(values.length <= 1, 'INVALID_ARGUMENTS', `参数 ${key} 重复。`); return values[0] ?? undefined; };
      if(url.pathname==='/api/clock/forecast'){
        assert(!write,'WEB_METHOD_NOT_ALLOWED','仅支持读取。',405);
        const span=query('span')||'day';
        assert(['hour','day','week','month'].includes(span),'INVALID_ARGUMENTS','时间跨度无效。',400);
        const result=await applications.invoke('com.yinbaiyuan.time-management','desktop.timeline',{span});
        assert(result?.ok&&result.data,'TIME_UNAVAILABLE','暂时无法读取时间管理。',503);
        json(200,result.data);
        return true;
      }
      if(url.pathname==='/api/work-stats'){
        const zones=url.searchParams.getAll('timeZone'),refresh=url.searchParams.getAll('refresh'),view=url.searchParams.getAll('view');
        assert(!view.length||view.length===1&&view[0]==='summary','INVALID_ARGUMENTS','统计视图无效。');
        assert(zones.length<=1&&refresh.length<=1&&(!refresh.length||refresh[0]==='1'),'INVALID_ARGUMENTS','统计参数无效。');
        const data=await applications.invoke('com.ksf.conversations','stats.read',{...(view.length?{summary:true}:{}),...(zones.length?{timeZone:zones[0]}:{}),refresh:refresh[0]==='1'});
        send(200,JSON.stringify({ok:!data.errors.length,data,errors:data.errors})+'\n');return true;
      }
      const path = query('path') ?? '', route = url.pathname;
      if (route === '/api/workbench/session' && !write) { json(200, { instanceId: files.instanceId, token, nonce, capabilities: ['workspace', 'git', 'applications-v1', 'ai-tasks-v1', 'codex-conversations-v1','host-terminal-v1','app-storage-v1','app-storage-runtime-v1','app-sessions-v1',...(options.frontend?.enabled?['ui-document-sessions-v1']:[]),'projects-v1','projects-management-v1','assets-v1','config-v1','runtime-monitor-v1'], sessionId: nonce }); return true; }
      if(route.startsWith('/api/files/')) {
        const method=route.slice('/api/files/'.length);
        if(method==='content') {
          const caller=applications.fileCaller(query('instanceId'));let ref;try{ref=JSON.parse(query('ref'));}catch{throw problem('FILE_PATH_INVALID','文件引用无效。');}
          if(write){request.allowLargeBody?.();assert(Number(request.headers['content-length']??0)<=MAX_FILE_BYTES,'FILE_TOO_LARGE','文件超过128 MiB。',413);json(200,await fileService.write(caller,{ref,ifMatch:query('ifMatch'),operationId:query('operationId'),contentDigest:request.headers['x-ksf-sha256']},request));return true;}
          const item=await fileService.openRead(caller,ref,{ifMatch:query('ifMatch')});
          try{response.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':item.info.size,'X-KSF-File-Version':item.info.version,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(ref.path.split('/').at(-1)||'download')});
            if(request.method==='HEAD'){response.end();return true;}
            async function* chunks(){let last;for(;;){const bytes=Buffer.allocUnsafe(64*1024),{bytesRead}=await item.handle.read(bytes,0,bytes.length,null);if(!bytesRead)break;if(last)yield last;last=bytes.subarray(0,bytesRead);}await item.verify();if(last)yield last;}
            await pipeline(Readable.from(chunks()),response);
          }finally{await item.handle.close();}return true;
        }
        assert(write,'WEB_METHOD_NOT_ALLOWED','文件查询与管理需要会话保护的POST。',405);
        assert(['stat','exists','list','readText','mkdir','copy','move','trash','listTrash','restore','purge','emptyTrash','operation','changes','unwatch'].includes(method),'APP_SERVICE_UNKNOWN','未知文件方法。');
        const body=await readJSON(request),caller=applications.fileCaller(body.instanceId);
        json(200,await fileService[method](caller,body.input));return true;
      }
      if (route.startsWith('/api/ai/')) {
        assert(write,'WEB_METHOD_NOT_ALLOWED','AI 配置与管理接口需要会话保护的 POST。',405);
        if(route==='/api/ai/material-upload') {
          const caller=applications.caller(query('instanceId'));
          const material=await ai.upload(caller,{name:query('name'),mimeType:request.headers['content-type']?.split(';')[0]},request);
          json(201,material);return true;
        }
        const input=await readJSON(request);
        if(route==='/api/ai/local-keys')json(200,await localKeys.manage(input));
        else if(route==='/api/ai/inspect')json(200,{...await ai.inspect(),backgroundErrors:applications.getBackgroundErrors().map(({appId})=>({appId,message:'应用后台异常，请查看应用诊断。'}))});
        else if(route==='/api/ai/agent')json(200,await ai.agentAdmin(input));
        else if(route==='/api/ai/desktop'){
          assert(input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).length===0,'INVALID_ARGUMENTS','Desktop 状态检查不接受操作参数。');
          const state=await codexConversations.check({appId:'ksf.workbench'});
          json(200,{available:state.available,contractVersion:state.contractVersion,platform:state.platform,...(state.executable?{executable:state.executable}:{}),permissionProfile:state.permissions?.id??null,...(state.code?{code:state.code,message:state.message}:{}),checkedAt:new Date().toISOString()});
        }
        else if(route==='/api/ai/config')json(200,await ai.config(input.kind,input.config));
        else if(route==='/api/ai/check'||route==='/api/ai/models'){
          assert(typeof input?.ifMatch==='string'&&/^[a-f0-9]{64}$/.test(input.ifMatch),'INVALID_ARGUMENTS','请刷新后重新选择连接。');
          json(200,route==='/api/ai/models'
            ? await ai.checkConnection(input.executorId,input.ifMatch,true)
            : await ai.checkConnection(input.executorId,input.ifMatch));
        }
        else if(route==='/api/ai/storage'){
          assert(input.operation==='estimate'||(input.operation==='clean'&&typeof input.version==='string'),'INVALID_ARGUMENTS','请先预估清理范围。');
          json(200,await ai.storage(input.operation==='clean'?input.version:undefined));
        }
        else if(route==='/api/ai/wallpaper')json(200,await wallpaperRequest(ai,input));
        else if(route==='/api/ai/probe'){
          assert(input&&typeof input==='object'&&!Array.isArray(input),'INVALID_ARGUMENTS','请提供测试参数。');
          const caller={appId:'ksf.ai-diagnostics'};
          const task=input.aiTaskId?await ai.get(caller,input.aiTaskId):await (async()=>{
            assert(input.confirm===true&&typeof input.operationId==='string'&&/^[a-f0-9-]{36}$/.test(input.operationId),'INVALID_ARGUMENTS','真实调用需要手动确认。');
            assert(typeof input.profileId==='string'&&['profiles','connections'].every(k=>typeof input.versions?.[k]==='string'&&/^[a-f0-9]{64}$/.test(input.versions[k])),
              'INVALID_ARGUMENTS','请刷新后重新确认模型和连接。');
            return ai.submitProbe(caller,{contractVersion:'ai-task-v1',profileId:input.profileId,idempotencyKey:input.operationId,
              instruction:'Reply only with OK.',inputs:[],outputSpec:{format:'text'},requirements:['text'],limits:{maxAttempts:1}},input.versions);
          })();
          // A cancelled turn can still hold its slot. Keep checking the same
          // task until the worker exits, without submitting another probe.
          const pending=task.status==='reconciling'||['pending','unknown'].includes(task.stopState);
          json(200,{aiTaskId:task.aiTaskId,status:pending||task.error?.outcomeUnknown?'reconciling':task.status,
            ...(pending?{pendingRecovery:true}:{})});
        }
        else if(route==='/api/ai/task') {
          json(200,await ai.adminGet(input.aiTaskId));
        } else throw problem('WEB_NOT_FOUND','AI 管理接口不存在。',404);
        return true;
      }
      if (route.startsWith('/app-assets/')) {
        assert(!write, 'WEB_METHOD_NOT_ALLOWED', '应用资源只支持读取。', 405);
        const match = route.match(/^\/app-assets\/([a-z][a-z0-9.-]{1,79})\/([a-f0-9]{64})\/(.+)$/); assert(match, 'APP_ASSET_NOT_FOUND', '应用资源不存在。', 404);
        // Imported code and CSS have content-addressed URLs. Launch and all
        // live data remain uncached. A different release always has a new URL.
        const asset=await applications.asset(match[1],match[2],match[3]);
        const stylesOrScript=/\.(?:m?js|css)$/.test(match[3]);
        const compressed=stylesOrScript&&asset.bytes.length>=4096&&/(?:^|,)\s*gzip\s*(?:,|$)/i.test(request.headers['accept-encoding']??'');
        const headers=stylesOrScript?{'Cache-Control':'private, max-age=31536000, immutable',Vary:'Accept-Encoding'}:{};
        if(compressed)headers['Content-Encoding']='gzip';
        send(200,compressed?await compressAsset(asset.bytes,{level:4}):asset.bytes,asset.type,headers);return true;
      }
      if (route.startsWith('/app-store/')) { assert(!write, 'WEB_METHOD_NOT_ALLOWED', '应用源资源只支持读取。', 405); const name = route.slice('/app-store/'.length); send(200, await applications.storeAsset(name), name.endsWith('.json') ? 'application/json' : 'application/octet-stream'); return true; }
      if (route.startsWith('/api/apps/')) {
        if (!write) {
          if (route === '/api/apps/cli/docs') {
            const appId=query('appId'),digest=query('digest');
            assert(typeof appId==='string'&&/^[a-z][a-z0-9.-]{1,79}$/.test(appId)&&typeof digest==='string'&&/^[a-f0-9]{64}$/.test(digest),'INVALID_ARGUMENTS','CLI 文档需要应用标识和完整包摘要。');
            json(200,await applications.cliDocs(appId,{expectedPackageDigest:digest,path:query('path')}));return true;
          }
          if (route === '/api/apps/icon-layer') { const asset=await applications.iconLayerAsset(query('key'),query('digest'));send(200,asset.bytes,asset.type,{'X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=31536000, immutable'});return true; }
          if (route === '/api/apps/installed') { json(200, await applications.snapshot()); return true; }
          if (route === '/api/apps/detail') { json(200,await applications.storeDetail(Object.fromEntries(url.searchParams)));return true; }
          if (route === '/api/apps/versions') { json(200,await applications.storeVersions(Object.fromEntries(url.searchParams)));return true; }
          if (route === '/api/apps/catalog') { json(200, await applications.catalog(Object.fromEntries(url.searchParams))); return true; }
          if(route==='/api/apps/file-read'){let params;try{params=JSON.parse(query('params')??'{}');}catch{throw problem('INVALID_ARGUMENTS','导出参数无效。');}assert(Buffer.byteLength(JSON.stringify(params))<=8192,'INVALID_ARGUMENTS','导出参数过大。');const file=await applications.download(query('instanceId'),params);send(200,file.bytes,'application/octet-stream',{'X-Content-Type-Options':'nosniff','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name),'Cache-Control':'no-store'});return true;}
          if (route === '/api/apps/media') {
            const asset=await applications.media({sourceId:query('sourceId'),appId:query('appId'),version:query('version'),digest:query('digest'),thumbnail:query('thumb')==='144'});
            send(200,asset.bytes,asset.type,{'X-Content-Type-Options':'nosniff','Cache-Control':asset.thumbnail?'private, max-age=31536000, immutable':'private, max-age=300'});return true;
          }
          throw problem('WEB_METHOD_NOT_ALLOWED', '应用操作需要 POST。', 405);
        }
        if(route==='/api/apps/import/preview'){
          assert(request.headers['content-type']?.split(';')[0]==='application/octet-stream','WEB_CONTENT_TYPE','应用包上传需要 application/octet-stream。',415);
          assert(Number(request.headers['content-length']??0)<=MAX_PACKAGE,'APP_PACKAGE_TOO_LARGE','应用包不能超过 32 MiB。',413);
          const chunks=[];let size=0;
          for await(const chunk of request){size+=chunk.length;assert(size<=MAX_PACKAGE,'APP_PACKAGE_TOO_LARGE','应用包不能超过 32 MiB。',413);chunks.push(chunk);}
          json(200,await applications.prepareImport(Buffer.concat(chunks),query('name')));return true;
        }
        const input = await readJSON(request);
        switch (route) {
          case '/api/apps/import/install': json(200,await applications.installImport(input));break;
          case '/api/apps/import/discard': await applications.discardImport(input.importId);json(200,{});break;
          case '/api/apps/source-switch/preview': json(200,await applications.previewSourceSwitch(input));break;
          case '/api/apps/updates/preview': json(200,await applications.previewBatchUpdates(input));break;
          case '/api/apps/updates/apply': json(200,await applications.applyBatchUpdates(input));break;
          case '/api/apps/migration/preview': json(200,await applications.previewIdentityMigration(input));break;
          case '/api/apps/migration/apply': json(200,await applications.applyIdentityMigration(input));break;
          case '/api/apps/migration/resume': json(200,await applications.resumeIdentityMigration());break;
          case '/api/apps/local': json(200,await applications.localApplication(input));break;
          case '/api/apps/preview': json(200,await applications.previewInstall(input));break;
          case '/api/apps/install': json(200, await applications.install(input)); break;
          case '/api/apps/source': json(200, await applications.saveSource(input)); break;
          case '/api/apps/source/remove': json(200, await applications.removeSource(input.id)); break;
          case '/api/apps/launch': {const documentRuntime=input.surface?.frontend&&input.surface.kind!=='service'?await options.frontend?.documentRuntime(input.surface.frontend):undefined;assert(!input.surface?.frontend||documentRuntime||input.surface.kind==='service','UI_RUNTIME_UNAVAILABLE','文档快照维护服务不可用。',503);json(200, await applications.launch(input.appId, input.digest, input.surface));break;}
          case '/api/apps/call': json(200, await applications.call(input.instanceId, input.method, input.params)); break;
          case '/api/apps/session/read': json(200, await sessions.read(applications.caller(input.instanceId),input));break;
          case '/api/apps/session/write': json(200, await sessions.write(applications.caller(input.instanceId),input));break;
          case '/api/apps/release': json(200, await applications.release(input.instanceId)); break;
          case '/api/apps/release-many': assert(Array.isArray(input.ids)&&input.ids.length<=256,'APP_CALL_INVALID','应用租约参数无效。'); await Promise.all(input.ids.map(id=>applications.release(id)));json(200,{});break;
          case '/api/apps/heartbeat': assert(Array.isArray(input.ids) && input.ids.length <= 256, 'APP_CALL_INVALID', '应用租约参数无效。'); json(200, await applications.heartbeat(input.ids)); break;
          case '/api/apps/change': json(200, await applications.changeApp(input.appId, input.action, input.force === true)); break;
          default: throw problem('WEB_NOT_FOUND', '应用接口不存在。', 404);
        }
        return true;
      }
      const fileReads = {
        '/api/workspace/tree': () => files.tree(path), '/api/workspace/file': () => files.read(path),
        '/api/workspace/search': () => files.search({ q: query('q'), path }),
      };
      const fileWrites = { '/api/workspace/save': files.save, '/api/workspace/create': files.create, '/api/workspace/move': files.move, '/api/workspace/unlock': files.unlock, '/api/workspace/upload': files.upload };
      if (Object.hasOwn(fileReads, route)) { assert(!write, 'WEB_METHOD_NOT_ALLOWED', '查询接口只支持 GET 或 HEAD。', 405); json(200, await fileReads[route]()); return true; }
      if (Object.hasOwn(fileWrites, route)) { assert(write, 'WEB_METHOD_NOT_ALLOWED', '写接口只支持 POST。', 405); const input = await readJSON(request); assert(typeof input.path === 'string' && input.path.length > 0, 'WORKSPACE_PATH_INVALID', '请选择文件路径。'); const result = await fileWrites[route](input); await git.invalidate(input.path, result.path ?? input.path).catch(()=>{}); json(200, result); return true; }
      if (route === '/api/workspace/media') { assert(!write, 'WEB_METHOD_NOT_ALLOWED', '图片接口只支持读取。', 405); const media = await files.media(path); send(200, media.bytes, media.type, { 'Content-Disposition': 'inline', 'Content-Security-Policy': "default-src 'none'; sandbox" }); return true; }
      if (route === '/api/git/repositories') { assert(!write, 'WEB_METHOD_NOT_ALLOWED', '仓库目录只支持读取。', 405); assert([undefined, '1'].includes(query('refresh')), 'INVALID_ARGUMENTS', 'refresh 必须是 1。'); json(200, path ? await git.owner(path) : await git.list({ refresh: query('refresh') === '1' })); return true; }
      const resource = route.match(/^\/api\/git\/repositories\/([a-f0-9]{64})\/(status|diff|history|commit|tree|refs|conflict|stash|settings)$/);
      if (resource) {
        assert(!write, 'WEB_METHOD_NOT_ALLOWED', '仓库查询只支持 GET 或 HEAD。', 405);
        const [, id, method] = resource;
        let data;
        switch (method) {
          case 'status': data = await git.status(id); break;
          case 'diff': assert(['0', '1', undefined].includes(query('staged')), 'INVALID_ARGUMENTS', 'staged 必须是 0 或 1。'); data = await git.diff(id, { path, staged: query('staged') === '1', rev: query('rev'), baseRev: query('baseRev') }); break;
          case 'history': data = await git.history(id, { path, offset: Number(query('offset') ?? 0), rev: query('rev'), q: query('q'), author: query('author') }); break;
          case 'commit': data = await git.commit(id, query('rev')); break;
          case 'tree': data = await git.tree(id, { path, rev: query('rev') }); break;
          case 'refs': data = await git.refs(id); break;
          case 'settings': data = await git.settings(id); break;
          case 'conflict': data = await git.conflict(id, path); break;
          case 'stash': data = await git.stashDetail(id, query('rev')); break;
        }
        json(200, data); return true;
      }
      if (route === '/api/git/operations') { assert(write, 'WEB_METHOD_NOT_ALLOWED', 'Git 动作需要 POST。', 405); json(202, await git.start(await readJSON(request))); return true; }
      const operation = route.match(/^\/api\/git\/operations\/([a-f0-9-]{36})$/);
      if (operation) { assert(!write, 'WEB_METHOD_NOT_ALLOWED', '操作状态只支持读取。', 405); json(200, await git.operation(operation[1])); return true; }
      throw problem('WEB_NOT_FOUND', '接口不存在。', 404);
    } catch (error) {
      // A cancelled streamed download has already sent headers (and may have closed the socket).
      // It cannot be replaced with a JSON error response.
      if (response && (response.headersSent || response.destroyed || response.writableEnded)) {
        if (!response.destroyed && !response.writableEnded) response.destroy();
        return true;
      }
      if(url.pathname==='/api/work-stats'){send(error.code==='INVALID_ARGUMENTS'?400:error.status??500,JSON.stringify({ok:false,error:{code:error.code??'WORK_STATS_READ_FAILED',message:error.code==='INVALID_ARGUMENTS'||error.status===405?error.message:'工作统计暂时无法读取，请重试。'}})+'\n');return true;}
      if(url.pathname.startsWith('/api/ability-store/')){const status=error.status??(error.code==='INVALID_ARGUMENTS'?400:409);send(status,JSON.stringify({ok:false,error:{code:error.code??'ABILITY_STORE_FAILED',message:error.message},...(error.details?{data:error.details}:{})})+'\n');return true;}
      const status = error.status ?? (error.code === 'INVALID_ARGUMENTS' ? 400 : error.code === 'ENOENT' ? 404 : error.code === 'EACCES' || error.code === 'EPERM' ? 403 : 500);
      send(status, JSON.stringify({ ok: false, error: { code: error.code ?? 'WORKBENCH_FAILED', message: error.status ? error.message : status === 404 ? '文件或目录已不存在。' : status === 403 ? '没有访问此文件的权限。' : '工作台操作失败，请重试并检查本机文件状态。' }, ...(error.data ? { data: error.data } : {}) }) + '\n');
    }
    return true;
  }
  return {start:host.start,resume:host.resume,quiesce:(...args)=>{for(const finish of desktopWaiters)finish();return host.quiesce(...args);},draining:host.draining,handle, nonce, files, git, applications, ai, codexConversations, communication:communicationReady,publishControl:control.publish, close:()=>{for(const finish of desktopWaiters)finish();return host.close();} };
}
