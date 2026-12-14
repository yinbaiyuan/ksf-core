export function futureScope(ui,view){
 if(ui.futureScope==='review'&&!ui.reviewProjectId&&!view.dueProjects.length&&!ui.futureReviewFinished)return 'all';
 return ui.futureScope||((ui.reviewProjectId||view.dueProjects.length)?'review':'all');
}
export function reviewTarget(ui,view){return view.pools?.find(p=>p.role===ui.futureScope)?.id||ui.reviewProjectId||view.dueProjects[0]?.id||null;}
export function restoreFutureNavigation(value){
 if(!value?.ui)return value;
 const normalize=location=>location?.page==='checks'?{...location,page:'future',futureScope:'review',futureReviewFinished:false}:location;
 const ui=normalize(value.ui),locations={...ui.perspectiveLocations};
 if(locations.checks){locations.future={...normalize(locations.checks),reviewProjectId:locations.checks.reviewProjectId||ui.reviewProjectId};delete locations.checks;}
 return {...value,ui:{...ui,perspectiveLocations:locations}};
}
/** Keep hierarchy while searching. Ancestors are context, never counted as new review items. */
export function reviewRows(snapshot,search=''){
 const all=[...snapshot.ancestors,...snapshot.items],map=new Map(all.map(t=>[t.id,t])),query=search.trim().toLocaleLowerCase();
 const keep=new Set();
 for(const t of snapshot.items)if(!query||(t.name+' '+t.note).toLocaleLowerCase().includes(query)){let cur=t;while(cur){keep.add(cur.id);cur=cur.container.kind==='task'?map.get(cur.container.id):null;}}
 return all.filter(t=>keep.has(t.id));
}
