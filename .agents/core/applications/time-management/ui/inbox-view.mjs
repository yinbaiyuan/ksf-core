export const normalizeInboxView=value=>['all','collected','incomplete'].includes(value)?value:'all';
export const inboxRows=(items,view)=>normalizeInboxView(view)==='all'?items:items.filter(task=>normalizeInboxView(view)==='collected'?task.organization?.collected:!task.organization?.collected);

/** Keep saved perspective choices and retire the former inline-processing layout without touching task drafts. */
export function restoreInboxNavigation(value){
 if(!value?.ui)return value;
 const normalize=location=>({...location,inboxView:normalizeInboxView(location.inboxView),...(location.page==='tasks'&&location.taskScope==='unarranged'?{taskScope:'inbox'}:{})});
 const ui=normalize(value.ui),locations={...ui.perspectiveLocations};
 if(locations.tasks)locations.tasks=normalize(locations.tasks);
 return {...value,ui:{...ui,perspectiveLocations:locations}};
}
