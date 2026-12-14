/** Fixed workflow vocabulary is protected without a separate user-maintained rule. */
const GROUPS=[
 ['actionable','可行动吗',['无用垃圾','将来也许','参考资料','需要行动']],
 ['actionType','如何行动',['2分钟做完','安排为项目','指派给他人','日程表任务','下一步行动']],
 ['withWhom','和谁做',['自己','和团队','和家人','和他人']],
 ['energyDepth','精力深度',['碎片','专注','心流-工作','心流-成长']],
 ['assignee','指派给',['其他人']]
];
export function protectedTagIds(tags,organization={}){
 const byId=new Map(tags.map(t=>[t.id,t])),protectedIds=new Set();
 function ancestors(id){const out=new Set();while(id&&byId.has(id)&&!out.has(id)){out.add(id);id=byId.get(id).parentId;}return out;}
 const protect=id=>{for(const ancestor of ancestors(id))protectedIds.add(ancestor);};
 for(const id of organization.protectedTagIds||[])protect(id);
 for(const [key,name,children] of GROUPS){
  const configured=organization.classificationTags?.[key],matches=tags.filter(t=>!t.parentId&&t.name===name),group=configured?byId.get(configured):matches.length===1?matches[0]:null;
  if(!group)continue;protect(group.id);
  for(const child of tags)if(children.includes(child.name)&&child.id!==group.id&&ancestors(child.id).has(group.id))protect(child.id);
 }
 return protectedIds;
}
