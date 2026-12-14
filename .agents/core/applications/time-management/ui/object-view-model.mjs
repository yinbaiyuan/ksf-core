/** Normal tag browsing shows remaining actions; history is an explicit local choice. */
export const objectStatus=value=>value==='all'?'all':'active';
export function objectTaskFilter(kind,id,status,text=''){
 return {...(id?kind==='projects'?{projectId:id}:{tagId:id,includeChildren:true}:{}),...(text?{text}:{}),...(objectStatus(status)==='all'?{}:{status:'active',...(kind==='tags'?{inheritedClosed:false}:{})})};
}
export function objectSelection(kind,id,currentId){
 return {[kind+'Id']:id,selectedTask:null,inspectorKind:'object',objectType:kind,...(kind==='tags'&&id!==currentId?{tagsStatus:'active'}:{})};
}
export function restoreObjectNavigation(value){
 if(!value?.ui)return value;
 return {...value,ui:{...value.ui,tagsStatus:'active'}};
}
