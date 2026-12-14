/** Shared, side-effect-free interpretation of reusable prompts. */
export function referenceIndex(items = []) {
 const byId = new Map(items.map(item => [item.id, item])), children = new Map();
 for (const item of items) {const parent = item.parentId || null; if (!children.has(parent)) children.set(parent, []); children.get(parent).push(item);}
 for (const group of children.values()) group.sort((a,b) => a.order-b.order || a.id.localeCompare(b.id));
 const rows = [], ancestors = new Map(), archived = new Set(), visited = new Set();
 function visit(parent, parents, inherited) {
  for (const item of children.get(parent) || []) {if (visited.has(item.id)) continue; visited.add(item.id);
   const hidden = inherited || item.archived; if (hidden) archived.add(item.id); ancestors.set(item.id, parents);
   rows.push({...item, depth:parents.length, hasChildren:!!children.get(item.id)?.length}); visit(item.id, [...parents,item.id], hidden);
  }
 }
 visit(null, [], false);
 return {byId, children, rows, ancestors, archived, active:rows.filter(item => !archived.has(item.id))};
}
/** @param {any} index @param {{query?:string,collapsed?:string[],showArchived?:boolean}} options */
export function referenceRows(index, {query='', collapsed=[], showArchived=false} = {}) {
 const candidates = showArchived ? index.rows : index.active, folded = new Set(collapsed), q=query.trim().toLocaleLowerCase();
 if (q) {const matches = new Set();for(const item of candidates) if ((item.name+' '+item.note).toLocaleLowerCase().includes(q)) {matches.add(item.id);for(const parent of index.ancestors.get(item.id)||[]) matches.add(parent);}
  return candidates.filter(item => matches.has(item.id)).map(item => ({...item,expanded:true}));
 }
 return candidates.filter(item => !(index.ancestors.get(item.id)||[]).some(parent => folded.has(parent))).map(item => ({...item,expanded:!folded.has(item.id)}));
}
export function referencePath(index, id, includeSelf=true) {return [...(index.ancestors.get(id)||[]),...(includeSelf?[id]:[])].map(id=>index.byId.get(id)?.name).filter(Boolean).join(' / ');}
export function referenceParentNodes(index, excludeId) {
 const excluded=new Set(excludeId?[excludeId,...index.rows.filter(item=>(index.ancestors.get(item.id)||[]).includes(excludeId)).map(item=>item.id)]:[]);
 const visit=parent=>(index.children.get(parent)||[]).filter(item=>!excluded.has(item.id)).map(item=>({id:item.id,label:item.name+(index.archived.has(item.id)?' · 已归档':''),children:visit(item.id)}));
 return [{id:'__root',label:'清单根层',children:visit(null)}];
}
export function mergeReferenceFields(base, local, latest) {
 const patch={},conflicts=[];for(const field of Object.keys(local)) {if(JSON.stringify(local[field])===JSON.stringify(base[field]))continue;
  if(JSON.stringify(latest[field])!==JSON.stringify(base[field])&&JSON.stringify(latest[field])!==JSON.stringify(local[field])) conflicts.push(field);else patch[field]=local[field];
 }return {value:{...latest,...patch},conflicts};
}
export function referenceReview(index, review) {
 const ids=new Set(index.active.map(item=>item.id)), seen=new Set((review?.seenIds||[]).filter(id=>ids.has(id))), skipped=new Set((review?.skippedIds||[]).filter(id=>ids.has(id)&&!seen.has(id)));
 const current=index.active.find(item=>item.id===review?.currentItemId)||index.active.find(item=>!seen.has(item.id)&&!skipped.has(item.id))||null;
 return {current,seenIds:[...seen],skippedIds:[...skipped],total:ids.size,visited:seen.size+skipped.size};
}
export function advanceReferenceReview(index, review, action, roundId) {
 const state=referenceReview(index,review),current=state.current;
 if(action==='restart'||!review)return {roundId,seenIds:[],skippedIds:[],currentItemId:index.active[0]?.id||null};
 if(!current)return {...review,seenIds:state.seenIds,skippedIds:state.skippedIds,currentItemId:null};
 const at=index.active.findIndex(item=>item.id===current.id);
 if(action==='previous')return {...review,currentItemId:index.active[Math.max(0,at-1)]?.id||null};
 const seen=new Set(state.seenIds),skipped=new Set(state.skippedIds);seen.delete(current.id);skipped.delete(current.id);(action==='skip'?skipped:seen).add(current.id);
 const remaining=[...index.active.slice(at+1),...index.active.slice(0,at)].find(item=>!seen.has(item.id)&&!skipped.has(item.id));
 return {...review,seenIds:[...seen],skippedIds:[...skipped],currentItemId:remaining?.id||null};
}
