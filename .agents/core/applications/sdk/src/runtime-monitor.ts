import type {AIReasoningEffort} from './ai-tasks';
import type {ApplicationSDK} from './application-sdk';
export interface MonitorIssue {source?:string;code:string;message:string}
interface AIOutputSummary {
  outputFormat?:'text'|'json'|'image';
  image?:{width:number;height:number;size:number};
}
export interface MonitorTask extends AIOutputSummary {id:string;nativeId?:string;kind:'background'|'ai'|'conversation'|'terminal';name:string;appId:string;project?:string;status:string;version:string;startedAt:string|null;finishedAt?:string|null;observedAt?:string|null;actions:string[];error?:{message:string}|null;profileId?:string;model?:string|null;reasoningEffort?:AIReasoningEffort|null;turnId?:string|null;pid?:number;resourceNote?:string;historyScope?:string;stopConfirmed?:boolean|null}
export interface MonitorApplication {id:string;name:string;version:string;enabled:boolean;hasWindow:boolean;lifecycle:string;state:string;stopped:boolean;monitorVersion:string;windows:number;restarts:number;actions:string[];holds:Record<string,{reason:string}>;errors:MonitorIssue[];runtimes:{id:string;pid?:number;startedAt:string;reason:string;clients:number;calls:number;jobs:number}[]}
export interface MonitorProcess {pid:number;ppid:number;ownerId:string;start:string;cpuPercent:number|null;memoryBytes:number|null}
export interface MonitorResourceSample {at:string;cpuPercent:number|null;memoryBytes:number|null;processCount:number|null}
export interface RuntimeMonitorSnapshot {contractVersion:'runtime-monitor-v1';at:string;service:{state:string;pid:number;startedAt?:string;reason?:string;port?:number;version:string;actions:string[]};applications:MonitorApplication[];tasks:MonitorTask[];counts:Record<string,{active:number|null;running:number|null;queued:number|null;waiting:number|null}>;resources:{at:string|null;logicalCPUs?:number;memoryMetric?:string;processes:MonitorProcess[];total:{cpuPercent:number|null;memoryBytes:number|null;processCount:number|null};history:MonitorResourceSample[];error?:MonitorIssue};issues:MonitorIssue[];recentLimit:number}
export interface RuntimeMonitorAction {kind:'task'|'app'|'service';id:string;version:string;action:'start'|'stop'|'restart';operationId:string;force?:boolean}
export interface AIActivityStats {
  tasks:number;attempts:number;succeeded:number;failed:number;cancelled:number;unresolved:number;
  inputTokens:number|null;outputTokens:number|null;covered:number;peak:number|null;timedAttempts:number;
  waitMs:number|null;runMs:number|null;waitCount:number;runCount:number;
}
export interface AIActivityTask extends AIOutputSummary {
  id:string;appId:string;version:string;status:string;receivedAt:string;updatedAt:string;finishedAt:string|null;
  attempts:number;profileId?:string;model:string|null;reasoningEffort?:AIReasoningEffort|null;connection:string;waitMs:number;runMs:number|null;
  stopConfirmed:boolean|null;issue:string|null;canStop:boolean;
}
export interface AIActivity {
  hours:number;appId:string;at:string;held:boolean;dispatchVersion:string;free:number|null;incomplete:boolean;
  pools:{connections:string[];running:number;pendingExit:number;queued:number;limit:number;pausedUntil:number|null;probe:boolean}[];
  apps:(AIActivityStats&{appId:string;running:number;queued:number})[];
  total:AIActivityStats;trend:(AIActivityStats&{from:number})[];current:AIActivityTask[];history:AIActivityTask[];
}
export function createRuntimeMonitorClient(sdk:Pick<ApplicationSDK,'request'|'instanceId'>){
  const request=<T>(input:Record<string,unknown>,signal?:AbortSignal)=>sdk.request<T>('/api/runtime/monitor',{...input,instanceId:sdk.instanceId},signal);
  return {
    agentRuns:(offset=0)=>request<{appId:string;runId:string;createdAt:number;status:string}[]>({operation:'agentReview',offset}),
    agentRun:(runId:string,resolve=false,offset=0)=>request<import('./ai-agent').AgentRun & {nextOffset?:number;materials?:unknown[]}>({operation:'agentReview',runId,resolve,offset}),
    deleteAgentSession:(runId:string)=>request<{deleted:boolean}>({operation:'agentReview',runId,remove:true}),
    aiActivity:(hours:number,appId:string,signal?:AbortSignal)=>request<AIActivity>({operation:'aiActivity',hours,appId},signal),
    dispatch:(action:'pause'|'resume',version:string,operationId:string)=>request<{held:boolean}>({operation:'act',kind:'dispatch',id:'ai',action,version,operationId}),
    snapshot:(signal?:AbortSignal)=>request<RuntimeMonitorSnapshot>({operation:'snapshot'},signal),act:(input:RuntimeMonitorAction)=>request<unknown>({operation:'act',...input}),logs:(kind:'app'|'service',id:string)=>request<{text:string}>({operation:'logs',kind,id}),doctor:()=>request<{health:string;issues:MonitorIssue[];recovery:string}>({operation:'doctor'})};
}
