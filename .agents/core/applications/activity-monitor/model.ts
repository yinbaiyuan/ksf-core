import type {AIActivityTask, MonitorTask} from '@ksf/sdk/runtime-monitor';
export const kinds:Record<string,string>={background:'后台任务',ai:'AI 任务',conversation:'对话轮次',terminal:'终端会话'};
export const statuses:Record<string,string>={running:'执行中',queued:'排队中',waiting:'等待处理',retry_wait:'等待重试',reconciling:'待对账',cancelling:'正在停止',succeeded:'已完成',failed:'失败',cancelled:'已取消',unknown:'状态未知',stopped:'已停止',idle:'按需待机',blocked:'启动受阻'};
export const isActive=(task:Pick<MonitorTask,'status'>)=>!['succeeded','failed','cancelled','stopped','idle'].includes(task.status);
export function bytes(value:number|null|undefined){if(value===null||value===undefined||!Number.isFinite(value))return '—';return value>=1024**3?(value/1024**3).toFixed(2)+' GB':(value/1024**2).toFixed(1)+' MB';}
export function percent(value:number|null|undefined){return value===null||value===undefined?'—':value.toFixed(1)+'%';}
export function duration(start:string|null|undefined,end?:string|null,now=Date.now()){if(!start)return '—';const seconds=Math.max(0,Math.floor(((end?Date.parse(end):now)-Date.parse(start))/1000));if(!Number.isFinite(seconds))return '—';return seconds>=3600?Math.floor(seconds/3600)+'小时 '+Math.floor(seconds%3600/60)+'分':seconds>=60?Math.floor(seconds/60)+'分 '+seconds%60+'秒':seconds+'秒';}
export function filterTasks(tasks:MonitorTask[],{query='',kind='all',scope='active',sort='startedAt',descending=true,appNames={}}:{query?:string;kind?:string;scope?:string;sort?:string;descending?:boolean;appNames?:Record<string,string>}){
  const q=query.toLocaleLowerCase();return tasks.filter(t=>(kind==='all'||t.kind===kind)&&(scope==='all'||isActive(t))&&[t.name,t.appId,appNames[t.appId],t.project,kinds[t.kind],statuses[t.status]].some(v=>v?.toLocaleLowerCase().includes(q))).sort((a,b)=>{let x:string|number,y:string|number;if(sort==='elapsed'){x=Date.parse(a.finishedAt??new Date().toISOString())-Date.parse(a.startedAt??'');y=Date.parse(b.finishedAt??new Date().toISOString())-Date.parse(b.startedAt??'');}else{x=String(a[sort as keyof MonitorTask]??'');y=String(b[sort as keyof MonitorTask]??'');}const result=typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y));return (descending?-1:1)*(result||a.id.localeCompare(b.id));});
}


export function needsAttention(t: Pick<AIActivityTask,'status'|'issue'|'stopConfirmed'>) {
  return !!t.issue || t.status === 'failed' || (t.stopConfirmed === false && t.status === 'cancelled');
}

export function aiIssueHint(issue: string) {
  switch (issue) {
    case '原连接不可用': return '请恢复原连接，或取消排队后选用其他连接重新提交。';
    case '历史成果损坏': return '请恢复原任务的结果文件后重启服务，勿重复提交。';
    case '输出校验': return '请在调用应用中核对输出格式和校验规则。';
    case '结果待核对': return '等待原任务回执，确认结果前请勿重复提交。';
    case '图片生成': return '请核对调用方案的图片生成开关、模型权限和额度。';
    case '模型配置': return '请在 AI 服务设置中核对连接和模型配置。';
    case '存储空间不足': return '请在存储管理中检查可用空间。';
    case '连接拒绝或限流': return '请查看连接保护状态，待限制解除后再试。';
    case '超时': return '请核对任务截止时间和执行时长。';
    default: return '请在诊断与修复中检查服务状态。';
  }
}
