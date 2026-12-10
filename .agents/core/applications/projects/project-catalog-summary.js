// Count only the project's own validated governance documents, never linked projects.
export function projectCatalogSummary(record,expectedId){
 if(record?.format!=='documents')throw Error('旧格式项目暂不提供任务统计');
 if(!record.valid)throw Error('项目记录需要核对，暂无法统计');
 const id=record.project?.metadata?.id;
 if(!id||expectedId&&id!==expectedId)throw Error('项目身份已变化，请刷新后重试');
 return countProjectDocuments(id,record.documents??[]);
}

export function countProjectDocuments(id,entries){
 const documents=entries.filter(d=>d.metadata?.project?.id===id);
 const seen=new Set(),summary={milestones:0,total:0,completed:0,inProgress:0,blocked:0,other:0};
 for(const {metadata:m} of documents){
  if(!['milestone','task'].includes(m.kind)||!m.id||seen.has(m.id))continue;
  seen.add(m.id);
  if(m.kind==='milestone'){summary.milestones++;continue;}
  summary.total++;
  if(m.status==='completed')summary.completed++;
  else if(['in_progress','active'].includes(m.status))summary.inProgress++;
  else if(m.status==='blocked')summary.blocked++;
  else summary.other++;
 }
 return summary;
}

// Cover and legend use the same state categories; names never assign decorative colors.
export const PROJECT_CATALOG_STATES=[
 {tone:'active',label:'进行中'},
 {tone:'completed',label:'已完成'},
 {tone:'review',label:'待验收'},
 {tone:'blocked',label:'受阻'},
 {tone:'paused',label:'已暂停'},
 {tone:'neutral',label:'未开始 / 取消 / 归档'}
];
export function projectCoverTone(project){
 if(project.scope==='archived')return 'neutral';
 if(['active','in_progress'].includes(project.status))return 'active';
 return ['completed','review','blocked','paused'].includes(project.status)?project.status:'neutral';
}

export function legacyCatalogSummary(planRecord,scan){
 if(!['present','missing'].includes(planRecord?.state)||!planRecord.plan)throw Error('旧项目清单尚未完整读取');
 if(scan?.warnings?.length)throw Error('旧项目任务未完整读取，请核对后重试');
 const plan=planRecord.plan,summary={milestones:plan.stages.length,total:0,completed:0,inProgress:0,blocked:0,other:0,basis:'legacy'};
 const tasks=[...plan.items.map(item=>({id:item.id,path:item.source?.path,taskId:item.source?.taskId,status:item.state})),...scan.tasks.filter(task=>task.schema==='checkpoint').map(task=>({id:task.taskId,path:task.path,taskId:task.taskId,status:task.state}))];
 const ids=new Set(),paths=new Set(),sources=new Set();
 for(const task of tasks){
  if(task.id&&ids.has(task.id)||task.path&&paths.has(task.path)||task.taskId&&sources.has(task.taskId))continue;
  if(task.id)ids.add(task.id);if(task.path)paths.add(task.path);if(task.taskId)sources.add(task.taskId);
  summary.total++;
  if(task.status==='completed')summary.completed++;else if(task.status==='in_progress')summary.inProgress++;else if(task.status==='blocked')summary.blocked++;else summary.other++;
 }
 return summary;
}
