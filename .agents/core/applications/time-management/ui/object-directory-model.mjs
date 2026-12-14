/** Flatten only expanded paths; keep stable sibling order and complete tree semantics. */
export function directoryRows(rows,expandedIds){
 const children=new Map(),expanded=new Set(expandedIds),result=[];
 for(const row of rows){const parent=row.parentId||null;if(!children.has(parent))children.set(parent,[]);children.get(parent).push(row);}
 for(const values of children.values())values.sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
 function visit(parentId,depth){const siblings=children.get(parentId)||[];siblings.forEach((row,index)=>{const hasChildren=!!children.get(row.id)?.length;result.push({...row,depth,parentId,hasChildren,expanded:hasChildren&&expanded.has(row.id),position:index+1,siblingCount:siblings.length});if(hasChildren&&expanded.has(row.id))visit(row.id,depth+1);});}
 visit(null,0);return result;
}
