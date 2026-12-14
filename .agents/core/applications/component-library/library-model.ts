import type {CatalogItem, CatalogGroup} from './catalog';
export type DetailTab = 'preview' | 'usage' | 'api';
export const detailTabs: {id: DetailTab; label: string}[] = [{id:'preview',label:'预览'},{id:'usage',label:'用法'},{id:'api',label:'API'}];
export interface LibraryFilters {query:string;availability:'all'|'available'|'planned';library:''|'Ant Design'|'Kokonut UI';kind:''|'component'|'composition'}
export const emptyFilters:LibraryFilters={query:'',availability:'all',library:'',kind:''};
export function readLibraryRoute(search:URLSearchParams,items:readonly CatalogItem[],groups:readonly CatalogGroup[]){
 const requested=search.get('section'),legacy=requested==='design-compare'||requested==='live-components';
 const section=legacy?'catalog':items.find(i=>i.available?.section===requested)?.available?.section??'catalog';
 const item=legacy?undefined:section==='catalog'?items.find(i=>i.id===search.get('item')):items.find(i=>i.available?.section===section);
 const group=item?groups.find(g=>g.items.some(i=>i.id===item.id)):legacy?undefined:groups.find(g=>g.id===search.get('group'));
 const tab:DetailTab=detailTabs.find(t=>t.id===search.get('tab'))?.id??'preview';
 return {section,item,group,tab,exampleId:search.get('example')??undefined,legacy};
}
export function hasLibraryFilters(f:LibraryFilters){return Boolean(f.query.trim()||f.library||f.kind||f.availability!=='all');}

/** Size consecutive runs without changing reading order. A run of four in
 * three columns becomes 2 + 2. A single compact example gets its own row. */
export function galleryColumns(full:readonly boolean[],max:2|3):number[]{
  const columns:number[]=[];
  for(let at=0;at<full.length;){
    if(full[at]){columns.push(1);at++;continue;}
    let end=at+1;
    while(end<full.length&&!full[end])end++;
    while(at<end){
      const remaining=end-at;
      const count=max===3&&remaining===4?2:Math.min(remaining,max);
      for(let i=0;i<count;i++)columns.push(count);
      at+=count;
    }
  }
  return columns;
}

/** One order shared by the index, next/previous, keyboard and the code pane. */
const exampleGroups = ['基础用法', '样式与状态', '进阶交互', '组合场景'];
export function exampleIndex<T extends { id: string; group?: string }>(
  examples: readonly T[], showcase?: {recommended?: string; settings?: readonly string[]},
) {
  const pinned = new Set([showcase?.recommended ?? examples[0]?.id, ...(showcase?.settings ?? [])]);
  const groups = new Map<string, T[]>();
  const add = (name: string, item: T) => {
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(item);
  };
  for (const id of pinned) {
    const item = examples.find(e => e.id === id);
    if (item) add('常用示例', item);
  }
  for (const name of exampleGroups) groups.set(name, []);
  for (const item of examples) {
    if (!pinned.has(item.id)) add(item.group ?? exampleGroups[0], item);
  }
  return Array.from(groups, ([name, entries]) => ({ name, entries })).filter(g => g.entries.length);
}
