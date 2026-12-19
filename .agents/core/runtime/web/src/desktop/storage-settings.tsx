import {AIStorage} from './ai-maintenance';
import {useEffect,useRef,useState} from 'react';
import {Button} from '@ksf/sdk/button';
import {Switch} from '@ksf/sdk/switch';
import {Dialog} from '@ksf/sdk/dialog';
import {Archive,ChevronDown,ChevronRight,ChevronUp,Hammer,History,RefreshCw,Search} from 'lucide-react';
import {ApplicationIcon} from '../apps/application-icon';
import {iconLayerCatalog} from './icon-layer-catalog';
import {storage,size,time} from './space-format';
import {WorkspaceStorage} from './workspace-storage';
import {SettingsStatus,settingsError,useSettingsDraft} from './settings-controls';
import './storage-settings.css';

type Kind='packages'|'local'|'core';
type Row={key:string;id?:string;name:string;version?:string;build?:number;size:number;reason:string;
  at:number;installedAt?:number;hasTree?:boolean};
type Category={items:Row[];size:number;groups?:{keys:string[];size:number}[];unavailable?:number};
type Inventory=Record<Kind,Category|null>&{automatic?:boolean;finder:boolean};
type Estimate={retain?:boolean;ticket:string;count:number;size:number};
type Sort='name'|'version'|'date'|'size';
const kinds:Kind[]=['packages','core','local'];
const labels={
  packages:{title:'历史应用包',icon:Archive,short:'保留的旧版应用原包',hint:'可将原包恢复到工程。删除后，无法再从这里恢复所选版本。',loss:'将永久删除所选原包和安装记录，无法再从这里恢复。'},
  core:{title:'Core 备份',icon:History,short:'旧系统版本，不含当前回退备份',hint:'每行显示单独删除可释放的空间。多选时会合并计算共享文件。',loss:'将永久删除所选历史备份，无法再从中找回旧版代码。当前系统和回退版本会保留。'},
  local:{title:'本地构建',icon:Hammer,short:'本机工程生成的应用包和重复文件',hint:'整理会保留原包，删除会彻底移除。当前、回退和最近三个版本受保护。',loss:'将永久删除所选构建包和对应的重复展开文件，不保留恢复副本。工程源码不受影响。'}
};
function date(row:Row){return row.installedAt||row.at;}
function version(row:Row,kind:Kind){
  if(kind==='core')return row.version?'升级至 '+row.version:'历史备份';
  const label=row.build?'构建 '+row.build:'仅打包';
  return row.version?row.version+' · '+label:label;
}
function Mark({kind}:{kind:Kind}){
  const Icon=labels[kind].icon;
  return <span className="space-mark" data-kind={kind}><Icon size={19} aria-hidden/></span>;
}
function savings(data:Category,selected:Set<string>){
  if(data.groups)return data.groups.reduce((n,g)=>n+(g.keys.every(k=>selected.has(k))?g.size:0),0);
  return data.items.reduce((n,r)=>n+(selected.has(r.key)?r.size:0),0);
}
const collator=new Intl.Collator('zh-CN',{numeric:true});

export function StorageSettings(){
  const [info,setInfo]=useState<Inventory>(),[kind,setKind]=useState<Kind|null>(null);
  const [busy,setBusy]=useState('正在计算占用…'),[message,setMessage]=useState(''),[error,setError]=useState('');
  const [query,setQuery]=useState(''),[app,setApp]=useState(''),[filter,setFilter]=useState('');
  const [selected,setSelected]=useState(new Set<string>()),[estimate,setEstimate]=useState<Estimate>();
  const [sort,setSort]=useState<Sort>('size'),[desc,setDesc]=useState(true);
  const selectAll=useRef<HTMLInputElement>(null),table=useRef<HTMLDivElement>(null),cancel=useRef<HTMLButtonElement>(null);
  const loading=useRef(false);
  const [revision,refreshWorkspace]=useState(0);
  useSettingsDraft(false,!!busy&&!!info);

  function clear(){
    setSelected(new Set());setEstimate(undefined);setMessage('');
    table.current?.scrollTo(0,0);
  }
  function open(next:Kind|null){
    clear();setApp('');setFilter('');setQuery('');setSort('size');setDesc(true);setKind(next);
    setError('');setMessage('');
  }
  async function run(operation:string,input:object={}){
    if(loading.current)return;
    loading.current=true;
    setBusy(({estimate:'正在核对所选内容…',remove:'正在删除，请稍候…',browse:'正在计算占用…'} as Record<string,string>)[operation]||'正在处理…');
    setError('');setMessage('');
    try {
      if(operation==='estimate'){
        const preview=await storage<Estimate>(operation,input);
        if(preview.count!==selected.size||(!('retain' in input&&input.retain)&&preview.size!==amount))
          throw new Error('所选内容的大小已变化，请重新选择。');
        setEstimate({...preview,retain:'retain' in input&&input.retain===true});
        return;
      }
      if(operation==='reveal'){await storage(operation,input);return;}
      if(operation==='policy'){
        const result=await storage<{automatic:boolean}>(operation,input);
        setInfo(current=>current&&{...current,automatic:result.automatic});
        return;
      }
      if(operation==='remove'){
        const result=await storage<{removed:number;size:number;incomplete:boolean}>(operation,input);
        const report=estimate?.retain?'已整理 '+result.removed+' 项，原包存入历史应用包。':'已删除 '+result.removed+' 项，移除 '+size(result.size)+'。';
        if(result.incomplete)setError(report+'部分内容未能处理，请重新核对列表和历史应用包。');
        else setMessage(report);
      }else if(operation==='restore'){
        await storage(operation,input);
        setMessage('原包已恢复到工程并固定，当前运行版本保持不变。');
      }
      setSelected(new Set());setEstimate(undefined);
      const fresh=await storage<Inventory>('browse');
      if(app&&!fresh[category]?.items.some(row=>row.id===app))setApp('');
      setInfo(fresh);
    }catch(e){
      setEstimate(undefined);
      setError(settingsError(e));
      if(operation==='remove'||operation==='estimate'||operation==='restore'){
        clear();
        try {setApp('');setQuery('');setFilter('');setInfo(await storage<Inventory>('browse'));}catch{setError('未能核实最新结果，请重新扫描后再操作。');setInfo(undefined);setKind(null);}
      }
    }finally{if(operation==='remove'||operation==='restore')refreshWorkspace(v=>v+1);loading.current=false;setBusy('');}
  }
  useEffect(()=>{void run('browse');},[]);
  const category=kind??'packages',meta=labels[category],data=info?.[category];
  const items=data?.items??[],apps=new Map<string,{name:string;size:number}>();
  for(const row of items)if(row.id) {
    const group=apps.get(row.id);
    apps.set(row.id,{name:row.name,size:(group?.size??0)+row.size});
  }

  const q=query.trim().toLowerCase();
  const rows=items.filter(r=>(!app||app===r.id)&&(!q||[r.name,r.id,r.version,r.key,version(r,category),time(date(r))].join(' ').toLowerCase().includes(q))&&
    (filter==='available'?!r.reason:filter==='protected'?!!r.reason:filter==='old'?date(r)<Date.now()-30*86400000:
      filter==='unused'?!r.build&&!r.hasTree:true));
  rows.sort((a,b)=>{
    const n=sort==='size'?a.size-b.size:sort==='date'?date(a)-date(b):
      collator.compare(sort==='name'?a.name:version(a,category),sort==='name'?b.name:version(b,category));
    return (desc?-n:n)||date(a)-date(b)||a.key.localeCompare(b.key);
  });
  const eligible=rows.filter(r=>!r.reason),picked=items.filter(r=>selected.has(r.key)),one=picked.length===1?picked[0]:undefined;
  const amount=data?savings(data,selected):0;
  const selectable=data?savings(data,new Set(eligible.map(r=>r.key))):0;
  const selectionText=picked.length?'已选 '+picked.length+' 项，删除可释放 '+size(amount):
    rows.length+' 项 · '+eligible.length+' 项可选'+(eligible.length?' · 共可释放 '+size(selectable):'');
  const all=eligible.length>0&&eligible.every(r=>selected.has(r.key));
  useEffect(()=>{if(selectAll.current)selectAll.current.indeterminate=!all&&eligible.some(r=>selected.has(r.key));});
  function toggle(r:Row){
    if(r.reason||busy||estimate)return;
    setMessage('');setError('');
    setSelected(prev=>{const next=new Set(prev);if(next.has(r.key))next.delete(r.key);else next.add(r.key);return next;});
  }
  function column(key:Sort,title:string){
    return <th scope="col" className={'space-'+key} aria-sort={sort===key?(desc?'descending':'ascending'):'none'}>
      <button onClick={()=>{setDesc(sort===key?!desc:key==='size'||key==='date');setSort(key);table.current?.scrollTo(0,0);}}>
        {title}{sort===key&&(desc?<ChevronDown size={14}/>:<ChevronUp size={14}/>)}
      </button>
    </th>;
  }
  const feedback=error?<SettingsStatus error>{error}</SettingsStatus>:busy||message?<span role="status">{busy||message}</span>:null;
  const unknown=items.filter(r=>r.reason==='待核实').length;
  const retain=estimate?.retain;
  const summary=one?one.name+' · '+version(one,category)+' · '+time(date(one)):new Set(picked.map(r=>r.name)).size+' 个'+(category==='core'?'版本':'应用');
  return <>
    <WorkspaceStorage revision={revision}/>
    <AIStorage/>
    <section className="space-home" aria-label="构建与备份">
      <div className="space-top"><strong>构建与备份</strong>
        <Button size="small" disabled={!!busy} onClick={()=>void run('browse')}><RefreshCw size={14}/>刷新构建与备份</Button>
      </div>
      {!kind&&feedback}
      {info&&<>
        <div className="space-categories">{kinds.map(k=>{
          const group=info[k];
          return <button key={k} disabled={!group||!!busy} onClick={()=>open(k)}>
            <Mark kind={k}/><span className="space-copy"><strong>{labels[k].title}</strong>
              <small>{group?group.items.length+' 项 · '+labels[k].short:'无法核实，请重新扫描'}</small></span>
            <span>{group?size(group.size):'—'}</span><ChevronRight size={17} aria-hidden/>
          </button>;
        })}</div>
        <small>以上内容已计入 KSF 总占用。这里按文件大小统计，可单独整理或永久删除。</small>
        {info.automatic!==undefined&&<div className="space-policy">
          <span className="space-copy"><strong>安装后自动整理</strong><small>保留最近三个构建，旧包移入历史应用包，移除重复展开文件。</small></span>
          <Switch label="安装后自动整理" checked={info.automatic} disabled={!!busy} onCheckedChange={enabled=>void run('policy',{enabled})}/>
        </div>}
      </>}
    </section>
    <Dialog open={!!kind} className="space-browser" width={814} centered showClose={false} closeOnOutside={false}
      title={<span className="space-title"><Mark kind={category}/>{meta.title}<span>— {data?size(data.size):'未统计'}</span></span>}
      description={meta.hint} onClose={()=>{if(busy||estimate)return false;open(null);}}
      footer={<><div className="space-note" aria-live="polite">{busy||message||(!error&&selectionText)}</div>
        <Button variant="solid" tone="primary" disabled={!!busy} onClick={()=>open(null)}>完成</Button></>}>
      <div className="space-tabs" role="group" aria-label="存储分类">
        {kinds.map(k=><button key={k} aria-pressed={kind===k} disabled={!!busy||!info?.[k]} onClick={()=>{if(k!==kind)open(k);}}>{labels[k].title}</button>)}
      </div>
      <div className="space-tools">
        <label><Search size={15}/><input type="search" placeholder="搜索名称、版本或日期" aria-label="搜索名称、版本或日期" value={query} disabled={!!busy} onChange={e=>{clear();setQuery(e.target.value);}}/></label>
        {category!=='core'&&<select aria-label="按应用筛选" value={app} disabled={!!busy} onChange={e=>{clear();setApp(e.target.value);}}>
          <option value="">全部应用</option>{[...apps].sort((a,b)=>b[1].size-a[1].size).map(([id,group])=><option value={id} key={id}>{group.name} · {size(group.size)}</option>)}
        </select>}
        <select aria-label="筛选内容" value={filter} disabled={!!busy} onChange={e=>{clear();setFilter(e.target.value);}}>
          <option value="">全部内容</option><option value="available">可删除</option>
          {category!=='core'&&<option value="unused">仅打包</option>}
          <option value="old">30 天前</option><option value="protected">受保护</option>
        </select>
      </div>
      {error&&feedback}
      <div className="space-table" ref={table} tabIndex={0} role="region" aria-label={meta.title+'明细'}>
        <table>
          <thead><tr><th className="space-check"><input type="checkbox" ref={selectAll} disabled={!eligible.length||!!busy} checked={all}
            aria-label="全选当前筛选中可删除的项目" onChange={()=>{setMessage('');setError('');setSelected(new Set(all?[]:eligible.map(r=>r.key)));}}/></th>
            {column('name','名称')}{column('version',category==='core'?'变更':'版本')}
            {column('date',category==='core'?'备份时间':category==='local'?'修改时间':'安装或归档时间')}
            {column('size',category==='core'?'可释放':'大小')}</tr></thead>
          <tbody>{rows.map(r=>{
            const label=r.name+' · '+version(r,category)+' · '+time(date(r)),checked=selected.has(r.key);
            return <tr key={r.key} data-picked={checked} data-locked={!!r.reason} onClick={()=>toggle(r)}
              title={label+' · '+(r.reason||size(r.size))+'\n'+r.key}>
              <td className="space-check"><input type="checkbox" disabled={!!busy||!!r.reason} aria-label={label+(r.reason?'，'+r.reason:'')} checked={checked}
                onClick={e=>e.stopPropagation()} onChange={()=>toggle(r)}/></td>
              <td><div className="space-row-title">{r.id?<ApplicationIcon appId={r.id} app={iconLayerCatalog.original(r.id)}/>:<Mark kind={category}/>}<span>{r.name}</span></div></td>
              <td>{version(r,category)}</td>
              <td>{r.reason?<span className="space-lock">{r.reason} · {time(date(r)).slice(5,10)}</span>:time(date(r))}</td>
              <td>{size(r.size)}</td>
            </tr>;
          })}</tbody>
        </table>
        {!rows.length&&<div className="space-empty">{!data?'无法核实此分类，请重新扫描。':!items.length?'此分类暂无内容':'没有符合筛选条件的内容'}</div>}
      </div>
      <div className="space-actions">
        {info?.finder&&<Button size="small" disabled={!!busy||!one} onClick={()=>void run('reveal',{category,key:one?.key})}>在访达中显示</Button>}
        {category==='packages'&&<Button size="small" disabled={!!busy||!one} onClick={()=>void run('restore',{id:one?.id,digest:one?.key})}>恢复原包</Button>}
        {category==='local'&&<Button size="small" disabled={!picked.length||!!busy} onClick={()=>void run('estimate',{category,keys:[...selected],retain:true})}>整理并保留原包…</Button>}
        <span>{unknown>0?unknown+' 项待核实':data?.unavailable?data.unavailable+' 个工程未统计':''}</span>
        <Button size="small" tone="danger" disabled={!picked.length||!!busy} onClick={()=>void run('estimate',{category,keys:[...selected]})}>删除…</Button>
      </div>
    </Dialog>
    <Dialog open={!!estimate} centered width={456} title={retain?'整理 '+estimate.count+' 项本地构建？':'永久删除 '+(estimate?.count??0)+' 项'+meta.title+'？'} className="space-confirm"
      description={summary+'，预计释放 '+size(estimate?.size??0)+'。'} initialFocus={cancel} showClose={false}
      closeOnOutside={false} onClose={()=>{if(busy)return false;setEstimate(undefined);}}
      footer={<><Button ref={cancel} disabled={!!busy} onClick={()=>setEstimate(undefined)}>取消</Button>
        <Button variant="solid" tone={retain?"primary":"danger"} disabled={!!busy} loading={!!busy} onClick={()=>void run('remove',{ticket:estimate?.ticket,confirmed:true})}>{retain?'整理':'永久删除'}</Button></>}>
      <p>{retain?'原包会移到历史应用包，只移除重复展开文件。仅打包的版本不释放空间。':meta.loss+'此操作无法撤销。'}</p>
      {picked.length>1&&<div className="space-chosen">{picked.map(r=><div key={r.key}>{r.name} · {version(r,category)} · {time(date(r))}</div>)}</div>}
    </Dialog>
  </>;
}
