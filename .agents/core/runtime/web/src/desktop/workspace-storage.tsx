import {useEffect,useRef,useState} from 'react';
import {Button} from '@ksf/sdk/button';
import {Dialog} from '@ksf/sdk/dialog';
import {Copy,ChevronDown,ChevronRight,ChevronUp,File,Files,Folder,FolderOpen,HardDrive,RefreshCw,Search} from 'lucide-react';
import {SettingsStatus,settingsError,useSettingsDraft} from './settings-controls';
import {storage,size,time} from './space-format';

type Entry={path:string;size:number;at:number;count:number;dir:boolean;link:boolean;reason:string;stamp:string;pending?:boolean;kind?:string;group?:string;retained?:string};
type Overview={at:number;size:number;count:number;finder:boolean;trash:boolean;largeCount:number;top:Entry[];skipped:number;symlinks:number};
type Progress={visited:number;seen:number;folder?:string;finder?:boolean};
type Listing={audit?:{files:number;checked:number;total:number;skipped:number;done:boolean};items:Entry[];availableCount:number;total:number;pages:number;size?:number};
type Preview={ticket:string;count:number;size:number};
type Sort='path'|'size'|'at'|'count';
const colors=['#2585ec','#16a590','#8163d4','#ed9446','#db6894','#8495ad'];
const aliases:Record<string,string>={'.agents':'系统与数据',repositories:'工程与资料库','.git':'版本历史'};
const name=(path:string)=>path.split('/').at(-1)!;
const parent=(path:string)=>path.split('/').slice(0,-1).join('/');
const runtimePath=(path:string)=>path.replace('.agents/runtime-data/','');
function retainedLabel(path:string){
  const dir=runtimePath(path).split('/').find(p=>/^(?:snapshot|preimage|candidate-r|final-source|source-corrected)/.test(p));
  if(!dir)return '保留版';
  return dir==='snapshot'?'升级前快照':dir==='preimage'?'上线前快照':dir.replace('candidate-r','第 ') + (dir.startsWith('candidate-r')?' 轮候选':'');
}
function copyTitle(r:Entry){
  const app=r.path.split('/applications/')[1]?.split('/')[0];
  const target=r.kind==='工程依赖'?(app??'工作台'):r.kind==='升级草稿'?name(r.path):'';
  return [r.group,r.kind==='升级草稿'?'草稿':r.kind,target].filter(Boolean).join(' · ');
}
const defaults={path:'',big:false,copies:false,q:'',available:false,page:0,sort:'size' as Sort,desc:true};
export function WorkspaceStorage({revision}:{revision:number}){
  const [round,rescan]=useState(0),[info,setInfo]=useState<Overview>(),[progress,setProgress]=useState<Progress>();
  const [problem,setProblem]=useState(''),[open,setOpen]=useState(false),[view,setView]=useState(defaults);
  const [list,setList]=useState<Listing>(),[pending,setPending]=useState(false),[error,setError]=useState('');
  const [chosen,choose]=useState(new Set<string>()),[preview,setPreview]=useState<Preview>(),[busy,setBusy]=useState('');
  const [notice,setNotice]=useState(''),cancel=useRef<HTMLButtonElement>(null),table=useRef<HTMLDivElement>(null);
  const {path,big,copies,q,page,available,sort,desc}=view;
  useSettingsDraft(false,!!busy);
  useEffect(()=>{
    let live=true,timer:number,refresh=!!(round||revision);
    setProblem('');setProgress(undefined);setInfo(undefined);
    async function poll(){
      try{
        const data=await storage<Progress|Overview>('workspace',{refresh});
        if(!live)return;
        refresh=false;
        if('at' in data){setInfo(data);setProgress(undefined);}
        else {setProgress(data);timer=window.setTimeout(poll,1000);}
      }catch(e){if(live)setProblem(settingsError(e));}
    }
    void poll();
    return ()=>{live=false;clearTimeout(timer);};
  },[round,revision]);

  useEffect(()=>{
    if(!open||problem)return;
    let live=true,timer:number;
    setPending(true);setList(undefined);setError('');choose(new Set());
    // The copy scan needs the final directory inventory. Don't race the last progress request.
    if(view.copies&&!info){setPending(false);return;}
    let retries=0;
    async function read(){
      try{
        const data=await storage<Listing>('workspace-list',view);
        if(!live)return;
        if(view.page&&view.page>=data.pages){setView({...view,page:Math.max(0,data.pages-1)});return;}
        retries=0;setList(data);setPending(false);
        if(!info||data.audit&&!data.audit.done)timer=window.setTimeout(read,info?900:2200);
      }catch(e){
        if(!live)return;
        if((e as {code?:string})?.code==='STORAGE_BUSY'&&retries++<8){
          timer=window.setTimeout(read,500);return;
        }
        setPending(false);setError(settingsError(e));
      }
    }
    timer=window.setTimeout(read,view.q?180:0);
    return ()=>{live=false;clearTimeout(timer);};
  },[open,view,info,problem]);
  function update(change:Partial<typeof view>){
    setNotice('');choose(new Set());setView({...view,page:0,...change});table.current?.scrollTo(0,0);
  }
  function browse(next='',large=false,review=false){
    update({...defaults,path:next,big:large,copies:review});setOpen(true);
  }
  const items=list?.items??[],eligible=items.filter(r=>!r.reason),picked=items.filter(r=>chosen.has(r.path));
  const amount=picked.reduce((n,r)=>n+r.size,0),all=eligible.length>0&&eligible.length===picked.length;
  const checking=copies&&!list?.audit?.done;
  const active=!checking&&!!info?.trash&&!pending&&!busy&&!preview;
  function toggle(row:Entry){
    if(row.reason||!active)return;
    const next=new Set(chosen);
    if(!next.delete(row.path))next.add(row.path);
    choose(next);setNotice('');
  }
  async function perform(op:'preview'|'trash'|'reveal',path?:string){
    if(busy)return;
    setBusy(op==='preview'?'正在核对所选内容…':op==='trash'?'正在移入废纸篓…':'正在定位…');setNotice('');setError('');
    try{
      if(op==='reveal')await storage('workspace-reveal',{path});
      if(op==='preview'){
        const result=await storage<Preview>('workspace-preview',{copies,paths:picked.map(r=>r.path),stamps:picked.map(r=>r.stamp)});
        if(result.size!==amount||result.count!==picked.length)throw Error('所选内容已变化，请重新扫描。');
        setPreview(result);
      }
      if(op==='trash'){
        const result=await storage<{moved:number;failed:string[];overview:Overview}>('workspace-trash',{ticket:preview?.ticket,confirmed:true});
        setPreview(undefined);choose(new Set());setInfo(result.overview);
        setNotice('已移入废纸篓 '+result.moved+' 项。'+(result.failed.length?result.failed.length+' 项未确认移入，请在访达核对。':'清倒废纸篓后释放空间。'));
      }
    }catch(e){setError(settingsError(e));setPreview(undefined);}
    finally{setBusy('');}
  }
  function column(key:Sort,title:string,style:string){
    return <th className={style} scope="col" aria-sort={sort===key?(desc?'descending':'ascending'):'none'}>
      <button disabled={!!busy} onClick={()=>update({sort:key,desc:sort===key?!desc:key!=='path'})}>{title}
        {sort===key&&(desc?<ChevronDown size={13}/>:<ChevronUp size={13}/>)}</button></th>;
  }
  const groups=info?.top.slice(0,5)??[];
  const rest=(info?.size||0)-groups.reduce((n,r)=>n+r.size,0);
  const crumbs=path?path.split('/'):[];
  const audit=list?.audit;
  const reviewHint=checking?(audit?'已核对 '+audit.checked+' / '+audit.total+' 个目录'+(audit.files?'，当前目录已检查 '+audit.files.toLocaleString()+' 项':'')+'。只列出与保留版一致的副本。':'正在准备核对历史副本…'):
    '已核对文件内容。移走后，旧演练环境可能无法直接运行。'+(audit?.skipped?'另有 '+audit.skipped+' 项未通过核对，已保留。':'');
  const scope=path==='.agents/runtime-data'?'这里包含运行状态、旧测试和升级资料。切换到「历史副本」可核对重复目录。':
    path==='.agents'?'系统源码、应用数据和运行资料仅供查看。历史构建请在「构建与备份」中管理。':
    '点击文件夹进入下一级。普通资料可移入废纸篓，受保护项仅供查看。';
  const scanning=progress?'已扫描 '+progress.visited.toLocaleString()+' 项 · '+size(progress.seen):'正在准备扫描…';
  return <>
    <section className="space-home workspace-home" aria-label="整个 KSF">
      <div className="space-top"><strong>整个 KSF</strong>
        <Button size="small" disabled={!info&&!problem} onClick={()=>rescan(v=>v+1)}><RefreshCw size={14}/>重新扫描</Button></div>
      {problem?<SettingsStatus error>{problem}</SettingsStatus>:<div className="space-summary">
        {info?<>
          <div><b>{size(info.size)}</b><span>磁盘占用 · {info.count.toLocaleString()} 项</span><span className="ws-at">{time(info.at).slice(5)} 扫描</span></div>
          <div className="space-bar" aria-hidden>{[...groups.map(r=>r.size),rest].map((n,i)=>n>0?<div key={i} style={{background:colors[i],flexGrow:n}}/>:null)}</div>
          <div className="ws-legend">{[...groups,null].map((r,i)=><button key={i} onClick={()=>browse(r?.dir?r.path:'')} title={r?.path??'查看全部内容'}>
            <i style={{background:colors[i]}}/><span>{r?aliases[r.path]??r.path:'其他'}</span><span>{size(r?.size??rest)}</span></button>)}</div>
        </>:<div className="ws-progress" role="status"><RefreshCw size={16}/><strong>{scanning}</strong><span>{progress?.folder||'可先浏览文件'}</span></div>}
        <div className="ws-links">
          <button onClick={()=>browse()}><FolderOpen size={18}/>文件浏览器<ChevronRight size={15}/></button>
          <button onClick={()=>browse('',true)}><Files size={17}/>大文件<span>{info?info.largeCount+' 项':'≥ 20 MiB'}</span><ChevronRight size={15}/></button>
          <button onClick={()=>browse('',false,true)}><Copy size={17}/>历史副本<ChevronRight size={15}/></button>
        </div>
      </div>}
      {info&&<small>含隐藏目录，硬链接只计一次。不跟随符号链接，不跨磁盘。{info.skipped?info.skipped+' 项无法读取或跨磁盘，未计入。':''}</small>}
    </section>
    <Dialog open={open} centered showClose={false} closeOnOutside={false} className="space-browser ws-browser" width={890}
      title={<span className="space-title"><span className="space-mark" data-kind="packages"><HardDrive size={21}/></span>KSF 存储空间
        <span>{list?.size!==undefined?'— '+size(list.size):''}</span></span>}
      description={!info?problem||scanning+(copies?'，完成后自动核对副本。':'，扫描完成后可勾选。'):!info.trash?'此设备仅支持浏览。':copies?reviewHint:big?'列出占用至少 20 MiB 的文件。点击路径可查看所在文件夹。':scope}
      onClose={()=>{if(busy||preview)return false;setOpen(false);}}
      footer={<><div className="space-note" aria-live="polite">{busy||notice||(picked.length?'已选 '+picked.length+' 项 · '+size(amount):list?list.total.toLocaleString()+' 项'+(info?.trash&&!checking?' · '+list.availableCount.toLocaleString()+' 项可选':''):'')}</div>
        <Button variant="solid" tone="primary" disabled={!!busy} onClick={()=>setOpen(false)}>完成</Button></>}>
      <div className="space-tabs" role="group" aria-label="浏览方式">
        <button aria-pressed={!big&&!copies} disabled={!!busy} onClick={()=>browse(path)}>文件浏览器</button>
        <button aria-pressed={big} disabled={!!busy} onClick={()=>browse(path,true)}>大文件</button>
        <button aria-pressed={copies} disabled={!!busy} onClick={()=>browse(path,false,true)}>历史副本</button>
      </div>
      {!big&&!copies&&<nav className="ws-crumbs" aria-label="当前位置">
        {['KSF',...crumbs].map((label,i)=><span key={i}>{i>0&&<ChevronRight size={13}/>}<button title={label} disabled={!!busy||i===crumbs.length}
          onClick={()=>browse(crumbs.slice(0,i).join('/'))}>{label}</button></span>)}
      </nav>}
      <div className="space-tools">
        <label><Search size={15}/><input type="search" disabled={!!busy} aria-label="搜索文件" placeholder={copies?'搜索演练类型、目录或保留位置':big?'搜索文件名或路径':'搜索当前文件夹'} value={q} onChange={e=>update({q:e.target.value})}/></label>
        {!copies&&<select aria-label="按可移除状态筛选" disabled={!!busy||!info?.trash} value={available?'yes':''} onChange={e=>update({available:!!e.target.value})}>
          <option value="">全部内容</option><option value="yes">仅可移入废纸篓</option>
        </select>}
      </div>
      {error&&<SettingsStatus error>{error}</SettingsStatus>}
      <div className="space-table" ref={table} tabIndex={0} role="region" aria-label="文件明细">
        <table>
          <thead><tr><th className="space-check"><input type="checkbox" disabled={!eligible.length||!active} checked={all} ref={el=>{if(el)el.indeterminate=!all&&!!picked.length;}}
            aria-label="全选本页可移入废纸篓的项目" onChange={()=>choose(new Set(all?[]:eligible.map(r=>r.path)))}/></th>
            {column('path',copies?'副本与来源':'名称','space-name')}{copies?<th className="space-version">保留位置</th>:column('count','内容与状态','space-version')}{column('at','修改时间','space-date')}{column('size','占用','space-size')}</tr></thead>
          <tbody>{items.map(r=>{
            const label=copies?copyTitle(r):name(r.path),status=r.reason||(r.dir?r.count.toLocaleString()+' 项':r.path.startsWith('repositories/')?'工程资料':'普通文件');
            return <tr key={r.path} data-picked={chosen.has(r.path)} data-locked={!!r.reason} title={r.path+'\n'+status+(r.dir&&!r.pending?' · '+r.count.toLocaleString()+' 项':'')} onClick={()=>toggle(r)}>
              <td className="space-check"><input type="checkbox" aria-label={r.path} checked={chosen.has(r.path)} disabled={!active||!!r.reason} onClick={e=>e.stopPropagation()} onChange={()=>toggle(r)}/></td>
              <td><div className="space-row-title">
                {r.dir?<button className="ws-folder" disabled={!!busy} onClick={e=>{e.stopPropagation();browse(r.path);}}><Folder/><span>{label}</span><ChevronRight/></button>:
                  <><File/><span>{label}</span></>}
                {(info||progress)?.finder&&!r.link&&<button className="ws-find" title="在访达中显示" aria-label={'在访达中显示 '+label} disabled={!!busy}
                  onClick={e=>{e.stopPropagation();void perform('reveal',r.path);}}><Search/></button>}
              </div>
              {copies&&<button className="ws-parent" title={r.path} disabled={!!busy} onClick={e=>{e.stopPropagation();browse(r.path);}}>{runtimePath(r.path)}</button>}
              {big&&<button className="ws-parent" title={parent(r.path)} disabled={!!busy} onClick={e=>{e.stopPropagation();browse(parent(r.path));}}>{parent(r.path)||'KSF'}</button>}</td>
              <td>{r.retained?<button className="ws-retained" title={r.retained} disabled={!!busy}
                onClick={e=>{e.stopPropagation();browse(r.retained);}}><span>{retainedLabel(r.retained)}</span><ChevronRight/></button>:
                <span className={r.reason?'space-lock':''}>{status}</span>}</td><td>{time(r.at)}</td><td>{r.pending?'—':size(r.size)}</td>
            </tr>;
          })}</tbody>
        </table>
        {!items.length&&<div className="space-empty">{pending?'正在读取…':error?'未能读取内容':!info?'正在扫描…':checking?'正在核对历史副本…':q||available?'没有符合筛选条件的内容':copies?'没有核实到可移除的历史副本':big?'没有达到 20 MiB 的文件':'此文件夹为空'}</div>}
      </div>
      <div className="space-actions">
        {list&&list.pages>1&&<><Button size="small" disabled={!page||!!busy} onClick={()=>update({page:page-1})}>上一页</Button>
          <small>{page+1} / {list.pages}</small><Button size="small" disabled={page+1>=list.pages||!!busy} onClick={()=>update({page:page+1})}>下一页</Button></>}
        <span>{copies?'仅核对已识别的演练目录，点击保留位置可查看原件。':''}</span>
        <Button size="small" tone="danger" disabled={!active||!picked.length} onClick={()=>void perform('preview')}>移入废纸篓…</Button>
      </div>
    </Dialog>
    <Dialog open={!!preview} className="space-confirm" centered showClose={false} width={490} initialFocus={cancel}
      title={'将 '+picked.length+' 项移入废纸篓？'} description={'占用 '+size(amount)+'，清倒废纸篓后才会释放磁盘空间。'}
      closeOnOutside={false} onClose={()=>{if(busy)return false;setPreview(undefined);}}
      footer={<><Button ref={cancel} disabled={!!busy} onClick={()=>setPreview(undefined)}>取消</Button>
        <Button variant="solid" tone="danger" disabled={!!busy} onClick={()=>void perform('trash')}>{busy||'移入废纸篓'}</Button></>}>
      {copies?<p>只移走下列副本，保留版不变。旧演练环境可能无法直接运行，请确认已不再使用。</p>:<p>{picked.some(r=>r.dir)?'所选文件夹及其中全部内容都会移走。':''}引用这些文件的链接可能失效。{picked.some(r=>r.path.startsWith('repositories/'))?'工程中可能出现未提交的删除记录。':''}</p>}
      <div className="space-chosen">{picked.map(r=><div key={r.path}>{r.retained&&<strong>移走 </strong>}{r.path} · {size(r.size)}{r.dir?' · '+r.count+' 项':''}
        {r.retained&&<div className="ws-keep"><strong>保留 </strong>{r.retained}</div>}</div>)}</div>
    </Dialog>
  </>;
}
