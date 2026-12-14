import {Select} from '@ksf/sdk/select';
import type {LibraryController} from './library-controller';
export function LibraryFilterFields({controller:c}:{controller:LibraryController}){
 return <>
  <Select label="交付情况" value={c.filters.availability} onValueChange={v=>c.updateFilter('availability',v as typeof c.filters.availability)} options={[{value:'all',label:'全部条目'},{value:'available',label:'已具备'},{value:'planned',label:'待实现'}]}/>
  <Select label="参考来源" value={c.filters.library||'all'} onValueChange={v=>c.updateFilter('library',(v==='all'?'':v) as typeof c.filters.library)} options={[{value:'all',label:'全部来源'},{value:'Ant Design',label:'Ant Design'},{value:'Kokonut UI',label:'Kokonut UI'}]}/>
  <Select label="条目类型" value={c.filters.kind||'all'} onValueChange={v=>c.updateFilter('kind',(v==='all'?'':v) as typeof c.filters.kind)} options={[{value:'all',label:'组件与组合'},{value:'component',label:'组件'},{value:'composition',label:'组合示例'}]}/>
 </>;
}
