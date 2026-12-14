/** Guided review is UI progress, never a task completion or a business object. */
export function guideItems(snapshot){
 const all=[...(snapshot.ancestors||[]),...snapshot.items],ids=new Set(snapshot.items.map(t=>t.id)),map=new Map(all.map(t=>[t.id,t])),children=new Map(),roots=[];
 for(const task of all){if(task.container?.kind==='task'&&map.has(task.container.id)){if(!children.has(task.container.id))children.set(task.container.id,[]);children.get(task.container.id).push(task);}else roots.push(task);}
 const sort=rows=>rows.sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id)),stack=sort(roots).reverse(),seen=new Set(),out=[];
 while(stack.length){const task=stack.pop();if(seen.has(task.id))continue;seen.add(task.id);if(ids.has(task.id))out.push(task);stack.push(...sort(children.get(task.id)||[]).reverse());}
 return out;
}
export function guideStamp(snapshot,task,map=new Map([...(snapshot.ancestors||[]),...snapshot.items].map(t=>[t.id,t]))){
 const versions=[task._version,snapshot.project._version];let cur=task;
 while(cur.container?.kind==='task'){cur=map.get(cur.container.id);if(!cur)break;versions.push(cur.id,cur._version);}
 return JSON.stringify(versions);
}
export function guideProgress(snapshot,saved){
 const items=guideItems(snapshot),seenVersions={},map=new Map([...(snapshot.ancestors||[]),...snapshot.items].map(t=>[t.id,t]));for(const task of items)if(saved?.seenVersions?.[task.id]===guideStamp(snapshot,task,map))seenVersions[task.id]=saved.seenVersions[task.id];
 const remaining=items.filter(t=>!seenVersions[t.id]),current=items.find(t=>t.id===saved?.currentId)||remaining[0]||null;
 return {items,current,seenVersions,seenCount:Object.keys(seenVersions).length,remaining,ready:!remaining.length,position:current?items.findIndex(t=>t.id===current.id)+1:0};
}
export function beginGuide(snapshot){return {schema:1,currentId:guideItems(snapshot)[0]?.id||null,seenVersions:{}};}
export function advanceGuide(snapshot,saved,id){
 const progress=guideProgress(snapshot,saved),task=progress.items.find(t=>t.id===id);if(!task)throw Error('事项已变化，请查看更新后的内容。');
 const seenVersions={...progress.seenVersions,[id]:guideStamp(snapshot,task)},at=progress.items.findIndex(t=>t.id===id),next=progress.items.slice(at+1).find(t=>!seenVersions[t.id])||progress.items.find(t=>!seenVersions[t.id]);
 return {...saved,schema:1,currentId:next?.id||null,seenVersions};
}
