import {timeRoam} from './time-roam.mjs';
import {desktopOverview} from './desktop-card.mjs';
import {requireOmniFocus} from './platform.mjs';
import {historyCall} from './history.mjs';
import {AutoSyncController} from './auto-sync.mjs';
import {dailyReviewCall,isDailyReview} from './daily-review.mjs';
import {processTask} from './task-processing.mjs';
import {independentAppointmentCall} from './independent-appointments.mjs';
import {HolidayService} from './holidays.mjs';
import {objectDeletionCall} from './object-deletion.mjs';
import {inboxAssessment} from './inbox.mjs';
import {inboxPerspectiveCall} from './inbox-perspective.mjs';
import {reviewQueue,reviewSnapshot} from './reviews.mjs';
import {hash} from './storage.mjs';
import {identityAlias,identitySession,IDENTITY_ARCHIVE} from './identity.mjs';
import {migrateSQLite} from './sqlite-migration.mjs';
import path from 'node:path';
import {timeMigration} from './task-time.mjs';
import {unifyArrangements} from './arrangement-migration.mjs';
import {taskAppointmentCall} from './task-appointments.mjs';
import {referenceCall,referenceAlias,isReferenceList} from './reference-lists.mjs';
import {Repository} from './repository.mjs';import {need,fail,localDay,addDays} from './dates.mjs';import {overview,dayConditions,listTasks} from './projections.mjs';import {effective} from './model.mjs';
export const COMMANDS={
 'sync.inboxPerspective':['id','preview','previewToken','confirmed','inspect','restoreOperationId','taskId'],
 'history.get':[],'history.undo':['targetId'],'history.redo':['targetId'],'history.skip':['targetId','direction'],
 'tasks.process':['id','branch','form','expectedVersions','inboxOnly'],
 'dailyReview.list':[],'dailyReview.get':['date'],'dailyReview.save':['date','form'],'dailyReview.complete':['date','form','token'],
 'data.identitySession':[],'data.identityArchive':[],
 'data.migrateSQLite':['preview','previewToken'],'data.exportMarkdown':[],'workspace.changes':['sinceRevision','date'],
 'data.unifyArrangements':['preview','previewToken'],
 'tasks.appointments':['id'],'tasks.setAppointment':['id','appointmentId','data','taskIfMatch'],'tasks.cancelAppointment':['id','appointmentId','taskIfMatch'],'tasks.convertToPlan':['id','appointmentId','taskIfMatch'],
 'data.simplifyTaskTimes':['preview','previewToken'],'data.inspect':[],'data.init':[],'data.recover':[],'data.reindex':[],'data.backup':[],
 'tasks.list':['filter','offset','limit'],'tasks.get':['id'],'tasks.create':['name','note','container','tagIds','flagged','estimatedMinutes','businessLinks','plannedDate','afterTaskId'],'tasks.update':['id','patch'],'tasks.move':['id','container'],'tasks.organize':['id','destination','pool','container','tagIds'],'tasks.arrange':['id','container','plannedDate','estimatedMinutes','schedule'],'tasks.schedule':['id','plannedDate','estimatedMinutes','schedule'],'tasks.reschedule':['id','date'],'tasks.unschedule':['id'],'tasks.complete':['id','at','actualWorkDate'],'tasks.reopen':['id'],'tasks.drop':['id','at'],'tasks.progress':['id','text','occurredAt','actualMinutes','links'],
 'tasks.deletePreview':['id'],'tasks.delete':['id','previewToken','confirmed'],'tasks.restore':['deletionOperationId'],
 'projects.deletePreview':['id'],'projects.delete':['id','previewToken','confirmed'],'projects.restore':['deletionOperationId'],
 'projects.list':[],'projects.get':['id'],'projects.create':['name','note','type','tagIds','deferDate','plannedDate','dueDate','reviewInterval'],'projects.update':['id','patch'],
 'tags.deletePreview':['id'],'tags.delete':['id','previewToken','confirmed'],'tags.restore':['deletionOperationId'],
 'tags.list':[],'tags.get':['id'],'tags.create':['name','parentId','status','childrenAreMutuallyExclusive'],'tags.update':['id','patch'],
 'appointments.save':['id','data'],'appointments.cancel':['id'],
 'holidays.status':[],'holidays.configure':['patch'],'holidays.refresh':['year','force'],
 'timetable.get':[],'timetable.update':['data'],'settings.get':['id'],'settings.update':['id','patch'],
 'records.list':['date','text'],'records.get':['id'],'records.create':['name','note','date','startDate','endDate','refs','category'],'records.update':['id','patch'],
 'desktop.timeline':['span'],'desktop.overview':[],'workspace.overview':['date','mode'],'calendar.week':['startDate'],'reviews.list':['date'],'reviews.get':['id'],'reviews.mark':['id','confirmed','reviewedTaskIds','date','snapshotToken'],
 'sync.request':['reason'],'sync.configure':['patch'],'sync.preview':[],'sync.status':['compact'],'sync.import':['projectBindings'],'sync.run':[],'sync.resolve':['conflictId','choice'],'sync.reconcile':['pendingId','remoteId'],
 'referenceLists.list':[],'referenceLists.get':['id'],'referenceLists.create':['name','note','items'],'referenceLists.update':['id','patch'],'referenceLists.capture':['id','itemId','name','note'],'referenceLists.convertProject':['projectId','preview','previewToken'],
 'operations.get':['id'],'links.projects':[],'links.objects':['name','scope']
};
export class Application {
 constructor(root,options={}){this.repo=new Repository(root,{createSQLite:options.storageEngine!=='markdown'});this.options=options;this.sync=null;this.automatic=new AutoSyncController(this,options.automatic);this.holidays=new HolidayService(this,options.holidays);}
 async call(method,input={}){const out=await this.invoke(method,input);try{this.automatic.afterCall(method,input,out);}catch(e){if(out.ok)out.warnings=[...(out.warnings||[]),{code:'AUTO_SYNC_QUEUED_LATER',message:'保存已完成，同步将稍后重试：'+e.message}];}return out;}
 async invoke(method,input={}){try{need(Object.hasOwn(COMMANDS,method),'未知应用接口','UNSUPPORTED_CAPABILITY');need(input&&typeof input==='object'&&!Array.isArray(input),'接口参数需要对象');for(const key of Object.keys(input))need([...COMMANDS[method],'operationId','ifMatch','source'].includes(key),'不支持的参数：'+key);if(method==='settings.update'&&input.id==='connection'&&(input.patch?.enabled===true||input.patch?.automatic===true))requireOmniFocus(this.options.platform);const {operationId,ifMatch,source,...args}=input;let data,versions={},warnings=[];if(method.endsWith('.get')&&['tasks','projects','tags'].includes(method.split('.')[0]))args.id=identityAlias(this.repo,method.split('.')[0],args.id);
 if(method.startsWith('history.'))return {ok:true,...await historyCall(this,method,input),warnings:[],errors:[]};else if(method==='sync.request')return this.automatic.request(input);else if(method==='data.identityArchive')data=this.repo.store.json(IDENTITY_ARCHIVE);else if(method==='data.identitySession')data=identitySession(this.repo);else if(method==='data.migrateSQLite')return {ok:true,...migrateSQLite(this.repo,input,this.options.migration||{}),warnings:[],errors:[]};else if(method==='data.exportMarkdown'){need(this.repo.store.engine==='sqlite','请先迁移SQLite');need(typeof operationId==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(operationId),'导出需要稳定操作编号');const prior=this.repo.store.receipt(operationId);if(prior){need(prior.payload===hash({operationId,op:method}),'同一操作编号对应不同内容','OPERATION_CONFLICT');return {ok:true,...prior.result,replayed:true,errors:[]};}const destination=path.join(path.dirname(this.repo.store.root),'导出',operationId);data=this.repo.store.exportMarkdown(destination,operationId);return {ok:true,...this.repo.store.transaction({operationId,op:method},()=>({data})),warnings:[],errors:[]};}else if(method==='data.unifyArrangements')return {ok:true,...unifyArrangements(this.repo,input),warnings:[],errors:[]};else if(method==='data.simplifyTaskTimes'){const out=timeMigration(this.repo,input);return {ok:true,...out,warnings:out.data?.warnings||[],errors:[]};}else if(method==='data.inspect')data=this.repo.store.inspect();else if(method==='data.init')return {ok:true,...this.repo.initialize({operationId}),warnings:[],errors:[]};else if(method==='data.recover'){this.repo.store.recover();return {ok:true,...this.repo.store.transaction({operationId,op:method},()=>({data:{recovered:true}})),warnings:[],errors:[]};}else if(method==='data.reindex')return {ok:true,...this.repo.store.reindex({operationId}),warnings:[],errors:[]};else if(method==='data.backup'){need(typeof operationId==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(operationId),'备份需要安全的稳定操作编号');const path=await import('node:path');return {ok:true,...this.repo.store.transaction({operationId,op:method},()=>({data:this.repo.store.backup(path.join(path.dirname(this.repo.store.root),'备份',operationId),operationId)})),warnings:[],errors:[]};}
 else if(method==='desktop.overview'||method==='desktop.timeline'){const read=()=>{data=method==='desktop.timeline'?timeRoam(this.repo,args):desktopOverview(this.repo);};this.repo.store.snapshot?this.repo.store.snapshot(read):read();}
 else if(method==='workspace.overview'){need(args.mode==null||['compact','full'].includes(args.mode),'工作区模式无效');const read=()=>{if(!this.repo.store.get('timetable','personal'))data={initialized:false,date:args.date};else {data=overview(this.repo,args.date,{compact:args.mode==='compact'});if(this.sync)data.sync=args.mode==='compact'?this.sync.summary():this.sync.status();data.revision=this.repo.store.revision?.()??null;}};this.repo.store.snapshot?this.repo.store.snapshot(read):read();}
 else if(method==='workspace.changes'){need(this.repo.store.engine==='sqlite','增量查询需要SQLite','MIGRATION_REQUIRED');this.repo.store.snapshot(()=>{const changeSets=this.repo.store.changes(args.sinceRevision);data={revision:this.repo.store.revision(),changeSets,unchanged:!changeSets.length};if(changeSets.length){data.workspace=overview(this.repo,args.date,{compact:true});if(this.sync)data.workspace.sync=this.sync.summary();data.workspace.revision=data.revision;}});}
 else if(method==='calendar.week'){const all=this.repo.all();data={startDate:args.startDate,days:Array.from({length:7},(_,i)=>dayConditions(all,addDays(args.startDate,i)))};}
 else if(['tasks.appointments','tasks.setAppointment','tasks.cancelAppointment','tasks.convertToPlan'].includes(method))return {ok:true,...taskAppointmentCall(this,method,input),warnings:[],errors:[]};
 else if(method.startsWith('dailyReview.'))return {ok:true,...dailyReviewCall(this,method,input),warnings:[],errors:[]};
 else if(method==='tasks.process')return {ok:true,...processTask(this,input),warnings:[],errors:[]};
 else if(method==='tasks.list')data=listTasks(this.repo,args);
 else if(method==='reviews.list'){const all=this.repo.all();data={items:reviewQueue(all),date:localDay(Date.now(),all.timetable.timezone),timezone:all.timetable.timezone};}
 else if(method==='reviews.get'){const read=()=>{data=reviewSnapshot(this.repo.all(),args.id);versions[data.project.id]=data.project._version;for(const t of [...data.items,...data.ancestors])versions[t.id]=t._version;};this.repo.store.snapshot?this.repo.store.snapshot(read):read();}
 else if(/^(tasks|projects|tags)\.(deletePreview|delete|restore)$/.test(method))return {ok:true,...objectDeletionCall(this,method,input),warnings:[],errors:[]};
 else if(method.startsWith('referenceLists.'))return {ok:true,...await referenceCall(this,method,input),warnings:[],errors:[]};
 else if(method.startsWith('appointments.'))return {ok:true,...independentAppointmentCall(this,method,input),warnings:[],errors:[]};
 else if(method.startsWith('holidays.'))return {ok:true,...await this.holidays.call(method,input),warnings:[],errors:[]};
 else if(method==='sync.inboxPerspective')return await inboxPerspectiveCall(this,input);
 else if(method.startsWith('sync.')){need(this.sync,'同步服务未加载','SOURCE_UNAVAILABLE');return await this.sync.call(method,input);}
 else if(method.startsWith('links.')){need(this.options.services?.call,'KSF项目服务暂不可用','SOURCE_UNAVAILABLE');const out=await this.options.services.call('projects',method==='links.projects'?'list':'governanceRead',[method==='links.projects'?{scope:'current'}:{name:args.name,scope:args.scope||'current'}]);need(!out.errors?.length,'KSF项目服务读取失败','SOURCE_UNAVAILABLE');data=method==='links.projects'?{items:(out.data?.projects||[]).map(p=>({id:p.id||p.metadata?.id,name:p.name||p.metadata?.name||p.directory,path:p.path,scope:'current'})).filter(p=>p.name)}:{items:(out.data?.documents||[]).filter(d=>['project','milestone','task'].includes(d.metadata.kind)).map(d=>({source:'ksf',type:d.metadata.kind,id:d.metadata.id,name:d.metadata.name,path:d.path,projectName:args.name,scope:args.scope||'current'}))};}
 else if(method==='operations.get'){data=this.repo.store.receipt(args.id)||this.repo.store.json('机器/透视规则操作/'+encodeURIComponent(args.id)+'.json');if(!data&&this.sync)try{data=this.sync.job(args.id);}catch(e){if(e.code!=='NOT_FOUND')throw e;}need(data,'操作回执尚未找到，请勿重发','NOT_FOUND');}
 else {const [kind,action]=method.split('.');if(action==='get'){const redirect=['tasks','projects'].includes(kind)&&referenceAlias(this.repo,kind,args.id);if(redirect)return {ok:true,data:{redirect},versions:{},warnings:[],errors:[]};const out=this.repo.get(kind,kind==='timetable'?'personal':args.id);data=out.data;versions[data.id]=out.version;if(kind==='tasks'){const all=this.repo.taskContext(data);const e=effective(data,all,all.timetable.timezone);data={...data,effective:e,organization:inboxAssessment(all)(data,e),processingReference:this.repo.store.json('机器/任务资料来源/'+data.id+'.json')};}}
 else if(action==='list'){const rows=this.repo.store.list(kind);data={items:rows.filter(x=>(!args.date||x.data.date===args.date)&&(!args.text||(x.data.name+' '+x.data.note).includes(args.text))).map(x=>({...x.data,_version:x.version}))};}
 else {if(kind==='records'&&(args.category==='daily-review'||args.patch?.category==='daily-review'||args.id&&isDailyReview(this.repo.get('records',args.id).data)))throw fail('INVALID_INPUT','日复盘请使用dailyReview接口，保留版本与快照');if(kind==='records'&&((args.id&&isReferenceList(this.repo.get('records',args.id).data))||args.category==='reference-list'||args.patch?.category==='reference-list'))throw fail('INVALID_INPUT','参考清单请使用referenceLists接口');const out=this.repo.mutate(method,args,{operationId,ifMatch,source});if(['tasks.schedule','tasks.arrange'].includes(method)&&out.data.plannedDate)try{const all=this.repo.all(),day=localDay((await import('./dates.mjs')).epoch(out.data.plannedDate,all.timetable.timezone),all.timetable.timezone);warnings=dayConditions(all,day).warnings;}catch(e){warnings=[{code:'PROJECTION_UNAVAILABLE',message:'安排已保存，暂未计算提醒：'+e.message}];}if(['tasks.schedule','tasks.arrange'].includes(method)&&args.schedule)warnings.push({code:'LEGACY_TIME_SIMPLIFIED',message:'旧执行范围已归档，任务采用计划与预计时长；固定预约转为时间表占用。'});return {ok:true,...out,warnings,errors:[]};}}
 return {ok:true,data,versions,operationId,warnings,errors:[]};
 }catch(e){return {ok:false,data:null,operationId:input?.operationId,warnings:[],errors:[{code:e.code||'INVALID_INPUT',message:e.message,details:e.details}]};}}
}
