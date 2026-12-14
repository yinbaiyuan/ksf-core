import {useState} from 'react';
import {Table,type TableColumn} from '@ksf/sdk/table';
import {Switch} from '@ksf/sdk/switch';
import {Checkbox} from '@ksf/sdk/checkbox';
import {Tag} from '@ksf/sdk/tag';
import '@ksf/sdk/component-examples/catalog-examples.css';
type Row={id:string;title:string;count:number;status:string};
const rows:Row[]=['评审纪要','交互稿','用户访谈','设备清单','验收记录','工期估算','灯光方案','联调清单','资料归档','变更记录','排期表','对照图'].map(
  (title,i)=>({id:String(i),title,count:(i*7+12)%29,status:i%3===0?'完成':'进行中'}));
const columns:TableColumn<Row>[]=[
  {id:'title',header:'资料名称',width:84,cell:row=>row.title},
  {id:'count',header:'记录数',width:76,cell:row=>row.count,sort:(a,b)=>a.count-b.count,align:'end'},
  {id:'status',header:'状态',width:80,cell:row=><Tag tone={row.status==='完成'?'success':'primary'}>{row.status}</Tag>,
    filter:{options:[{value:'进行中',label:'进行中'},{value:'完成',label:'完成'}],match:(row,value)=>row.status===value}},
];
export function TableBasicExample(){
  const [compact,density]=useState(true),[single,mode]=useState(false),[paged,paginate]=useState(true);
  const [loading,busy]=useState(false),[selected,select]=useState<string[]>([]);
  return <div className="ksf-demo-stack">
    <div className="ksf-demo-options">
      <label>紧凑 <Switch size="small" label="紧凑" checked={compact} onCheckedChange={density}/></label>
      <label>分页 <Switch size="small" label="分页" checked={paged} onCheckedChange={paginate}/></label>
      <Checkbox label="单选" checked={single} onCheckedChange={on=>{mode(on);if(on)select(selected.slice(0,1));}}/>
      <Checkbox label="加载中" checked={loading} onCheckedChange={busy}/>
    </div>
    <Table label="项目资料" rows={rows} getId={row=>row.id} columns={columns}
      selectable selectionMode={single?'single':'multiple'} selectedIds={selected} onSelectionChange={select}
      size={compact?'small':'medium'} loading={loading} pagination={paged?{defaultPageSize:4}:false}/>
    <output role="status">{loading?'模拟加载中，取消勾选即可恢复':`共 ${rows.length} 份资料 · 已选 ${selected.length} 份`}</output>
  </div>;
}
