// A presentation of the MD frontmatter only. No inferred summaries or workflow state.
const primaryKeys=['name','short_name','description','status','owner','next_action','updated'];
export function objectMetadata(metadata,{editing=false}={}){
 const keys=metadata.kind==='project'?primaryKeys:primaryKeys.filter(key=>key!=='short_name');
 const primary=keys.filter(key=>Object.hasOwn(metadata,key)||(editing&&key==='short_name')).map(key=>({key,value:metadata[key]}));
 const other=Object.entries(metadata).filter(([key])=>!keys.includes(key)).map(([key,value])=>({key,value}));
 return {primary,other};
}
export function objectMetadataEdit(current,next){
 const metadata={...current,...next};
 if(current.kind==='project'&&Object.hasOwn(next,'short_name')){
  if(next.short_name===undefined)delete metadata.short_name;
  else if(next.short_name==='')metadata.short_name=null;
 }
 return {metadata,verification:JSON.stringify(current.verification)!==JSON.stringify(metadata.verification)||JSON.stringify(current.criterion_results)!==JSON.stringify(metadata.criterion_results)};
}

// Presentation hints only. Keep Markdown intact for anchors, copying and editing.
export function readingHeadings(text, titles){
 const first=/^(?:[ \t]*\r?\n)* {0,3}#[ \t]+([^\n]+)/.exec(text)?.[1].trim();
 const numbered=/^ {0,3}##[ \t]+(?:第[一二三四五六七八九十百\d]+[章节部分篇]|[（(]?[一二三四五六七八九十百\d]+[）)、.．\s])/m.test(text);
 return {repeated:!!first&&titles.includes(first),numbered};
}
