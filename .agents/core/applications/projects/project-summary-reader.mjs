import {countProjectDocuments} from './project-catalog-summary.js';

const check=(condition,message)=>{if(!condition)throw Error(message);};
async function mapLimit(items,work){let next=0;const out=new Array(items.length);await Promise.all(Array.from({length:Math.min(6,items.length)},async()=>{while(next<items.length){const at=next++;out[at]=await work(items[at]);}}));return out;}
const id=value=>typeof value==='string'&&value.length>0&&value.length<=512;
const sameRef=(ref,doc)=>ref?.id===doc.metadata.id&&ref.path===doc.path;
const changed=()=>Object.assign(Error('项目记录正在变化，请稍后重试'),{code:'PROJECT_SUMMARY_CHANGED'});

// A saved-metadata count, not a governance/acceptance verdict. Follow only the
// selected project's explicit ownership indexes; never traverse other projects.
export async function readIndexedProjectSummary(project,{readMetadata,verify}){
 for(let attempt=0;attempt<2;attempt++){
  const snapshots=[],documents=[],ids=new Set(),paths=new Set();
  const read=async path=>{const snapshot=await readMetadata(path);snapshots.push(snapshot);return{path,metadata:snapshot.metadata};};
  function validate(document,kind,schema){
   const m=document.metadata;
   check(m?.kind===kind&&id(m.id)&&[1,2].includes(m.governance_schema)&&(schema===undefined||m.governance_schema===schema),'项目统计原件类型或版本无效：'+document.path);
   const states=m.governance_schema===2?['planned','active','paused','review','completed','cancelled']:kind==='task'?['backlog','ready','in_progress','blocked','paused','review','completed','cancelled']:['planned','active','blocked','paused','review','completed','cancelled'];
   check(states.includes(m.status),'项目统计原件状态无效：'+document.path);
  }
  function references(value){
   check(Array.isArray(value)&&value.length<=20000,'项目统计索引不完整');
   for(const ref of value){
    check(id(ref?.id)&&typeof ref.path==='string'&&ref.path.startsWith(project.directory+'/')&&ref.path.endsWith('.md')&&!/[\\\x00-\x1f]/.test(ref.path)&&!ref.path.split('/').some(part=>['','..','.'].includes(part)),'项目统计索引超出当前项目或格式无效');
    check(!ids.has(ref.id)&&!paths.has(ref.path),'项目统计索引重复');ids.add(ref.id);paths.add(ref.path);
   }
   return value;
  }
  try{
   const root=await read(project.path);validate(root,'project');
   check(!project.metadata?.id||root.metadata.id===project.metadata.id,'项目身份已变化，请刷新后重试');ids.add(root.metadata.id);paths.add(root.path);
   const milestones=await mapLimit(references(root.metadata.milestones),async ref=>{
    const d=await read(ref.path);validate(d,'milestone',root.metadata.governance_schema);
    check(sameRef(ref,d)&&sameRef(d.metadata.project,root),'里程碑身份或项目归属不一致：'+d.path);return d;
   });
   const tasks=[];
   for(const milestone of milestones){documents.push(milestone);for(const ref of references(milestone.metadata.tasks))tasks.push({ref,milestone});}
   check(tasks.length<=20000,'项目任务统计超过读取上限');
   documents.push(...await mapLimit(tasks,async({ref,milestone})=>{
    const d=await read(ref.path);validate(d,'task',root.metadata.governance_schema);
    check(sameRef(ref,d)&&sameRef(d.metadata.project,root)&&sameRef(d.metadata.milestone,milestone),'任务身份或层级归属不一致：'+d.path);return d;
   }));
   const stable=await mapLimit(snapshots,verify);if(stable.some(ok=>!ok))throw changed();
   return{...countProjectDocuments(root.metadata.id,documents),projectId:root.metadata.id};
  }catch(error){if(error.code!=='PROJECT_SUMMARY_CHANGED'||attempt===1)throw error;}
 }
}
