import {lstatSync,readdirSync,existsSync} from 'node:fs';
import {copyPairs,compareCopy} from './runtime-copies.js';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const limit=100;
const byName=new Intl.Collator('zh-CN',{numeric:true});
const allocated=s=>s.blocks>0||s.blocks===0&&process.platform!=='win32'?s.blocks*512:s.size;
const identity=s=>[s.dev,s.ino,s.ctimeMs,s.mtimeMs,s.size,s.mode,s.nlink].join(':');
const stableName=/^(?:AGENTS|USER|BOT|project|milestone|(?:00)?task|archive|README)\.md$|^(?:manifest|package|package-lock)\.json$|\.(?:ksfapp|sqlite3?|db|lock|keep)$/i;
const media=/\.(?:mp[34]|m4[av]|mov|avi|mkv|webm|wav|flac|aac|ogg|jpe?g|webp|png|gif|heic|pdf|docx?|xlsx?|pptx?|key|pages|numbers|zip|7z|rar|tar|gz|dmg|csv|txt|md)$/i;

// A directory inherits restrictions from its contents, never the other way around.
function restriction(path,dir){
  const parts=path.split('/'),[top]=parts,name=parts.at(-1);
  if(parts.includes('.git'))return 'Git 版本历史';
  if(parts.includes('.ksf-local')||path.startsWith('.agents/runtime-data/storage/')||path.startsWith('.agents/runtime-data/core-history/'))return '请在构建与备份管理';
  if(top==='.agents'){
    if(parts[1]==='user-data')return '应用与用户数据';
    if(parts[1]!=='runtime-data')return 'KSF 系统';
    if(['storage','core-history'].includes(parts[2]))return '构建与备份';
    if(['system','service','runtime','applications','chat-state'].includes(parts[2]))return '系统运行状态';
    if(parts.some(p=>/backup|snapshot|preimage|protected/i.test(p)))return '备份与原件';
    return '系统运行资料';
  }
  if(top==='能力')return '能力管理';
  if(parts.includes('node_modules'))return '工程依赖';
  if(parts.some((p,i)=>p.startsWith('.')&&p!=='.DS_Store'&&!(i===0&&['.playwright-cli','.pytest_cache'].includes(p))))return '隐藏配置';
  if(stableName.test(name))return '受管文件';
  if(dir&&parts.length===1&&['档案','知识','项目','@收件箱','repositories'].includes(top))return '主目录';
  if(top==='项目'&&(parts.length===2||/^(?:M|T)\d+[-_]/.test(name)))return '项目结构';
  if(top==='repositories'&&(parts.length===2||(!dir&&!media.test(name))))return '工程文件';
  return '';
}

export function createWorkspaceIndex(root,move=process.platform==='darwin'&&existsSync('/usr/bin/trash')?
  file=>execFileSync('/usr/bin/trash',[file],{timeout:30000}):null){
  const device=lstatSync(root).dev,dirs=new Map(),large=[],links=new Map();
  let visited=0,skipped=0,symlinks=0,at=0,seen=0;
  function check(path){
    let file=root,s=lstatSync(file);
    for(const part of path?path.split('/'):[]){
      if(!s.isDirectory()||!part||part==='.'||part==='..'||part.includes('\\'))throw Error();
      file=join(file,part);
      s=lstatSync(file);
      if(s.dev!==device||s.isSymbolicLink())throw Error();
    }
    return s;
  }
  function bytes(path,s){
    if(s.isFile()&&s.nlink>1){
      if(!links.has(s.ino))links.set(s.ino,path);
      if(links.get(s.ino)!==path)return 0;
    }
    return allocated(s);
  }
  function row(path,s,size,count=0,blocked=false){
    const dir=s.isDirectory(),link=s.isSymbolicLink();
    const reason=link?'符号链接':!dir&&!s.isFile()?'特殊文件':restriction(path,dir)||
      (blocked?'含受保护项':!dir&&s.nlink>1?'硬链接':!move?'只读':'');
    return {path,size,count,dir,link,reason,at:s.mtimeMs,stamp:identity(s)};
  }
  // Keep directory totals and large files only. Read other file rows on demand.
  function* walk(path,s,verify){
    let size=verify?allocated(s):bytes(path,s),count=0,blocked=false;
    const dir=s.isDirectory();
    if(verify){
      if(restriction(path,dir)||(!dir&&(!s.isFile()||s.nlink>1)))throw Error();
      verify.update(JSON.stringify([path,identity(s)]));
    }else{
      seen+=size;
      if(++visited%2500===0){
        yield {visited,seen,folder:path.split('/').slice(0,3).join('/')};
        // Recheck the chain after yielding before reading further entries.
        try {if(check(dir?path:path.split('/').slice(0,-1).join('/')).isDirectory()===false)throw Error();}
        catch {throw Error('Storage changed during scan');}
      }
    }
    if(dir){
      let names;
      try {names=readdirSync(join(root,path));}
      catch(e){if(verify||!path)throw e;skipped++;blocked=true;names=[];}
      if(verify)names.sort();
      for(const name of names){
        const child=path?path+'/'+name:name;
        let stat;
        try {
          if(name.includes('\uFFFD'))throw Error();
          stat=lstatSync(join(root,child));
          if(stat.dev!==device)throw Error();
        }catch(e){if(verify)throw e;blocked=true;skipped++;continue;}
        const entry=yield* walk(child,stat,verify);
        size+=entry.size;count+=1+entry.count;blocked||=entry.blocked;
      }
      if(!verify)dirs.set(path,{size,count,blocked,ino:s.ino});
    }else if(!verify){
      if(s.isSymbolicLink())symlinks++;
      if(s.isFile()&&size>=20*2**20)large.push(row(path,s,size));
    }
    if(!verify&&!blocked)blocked=!!restriction(path,dir)||(!dir&&(!s.isFile()||s.nlink>1));
    return {size,count,blocked};
  }
  function folder(path){
    if(path&&(path.includes('\\')||path.split('/').some(p=>!p||p==='.'||p==='..')))throw Error();
    const info=dirs.get(path),statDir=check(path);
    if(!statDir.isDirectory()||(info&&statDir.ino!==info.ino)||(!info&&at))throw Error();
    const items=[];
    for(const name of readdirSync(join(root,path))){
      const child=path?path+'/'+name:name;
      let stat;
      try {if(name.includes('\uFFFD'))throw Error();stat=lstatSync(join(root,child));}catch{continue;}
      if(stat.dev!==device)continue;
      const item=stat.isDirectory()?dirs.get(child):null;
      if(stat.isDirectory()&&item?.ino!==stat.ino){
        items.push({...row(child,stat,0),pending:true,reason:at?'请重新扫描':'统计中'});
        continue;
      }
      items.push(row(child,stat,item?item.size:at?bytes(child,stat):allocated(stat),item?.count,item?.blocked));
    }
    return items;
  }
  const overview={finder:process.platform==='darwin',trash:!!move};
  function update(){
    const {size,count}=dirs.get('');
    const top=folder('').sort((a,b)=>b.size-a.size);
    Object.assign(overview,{at,size,count,skipped,symlinks,largeCount:large.length,top:top.slice(0,6)});
  }
  function* scan(){
    yield* walk('',check(''));
    at=Date.now();
    cache=null;offered.clear();
    update();
  }
  function subtract(item){
    const parts=item.path.split('/');
    while(parts.length){
      parts.pop();
      const parent=dirs.get(parts.join('/'));
      parent.size-=item.size;parent.count-=item.count+1;
    }
    for(let i=large.length-1;i>=0;--i){
      if(large[i].path===item.path||large[i].path.startsWith(item.path+'/'))large.splice(i,1);
    }
    if(item.dir)for(const key of dirs.keys())if(key===item.path||key.startsWith(item.path+'/'))dirs.delete(key);
  }
  // Copy review is opt-in. Ordinary browsing never starts a content hash.
  const copies=[],auditState={files:0,started:false,done:false,checked:0,total:0,skipped:0};
  function* audit(){
    if(!at||auditState.started)return;
    auditState.started=true;
    const pairs=copyPairs(dirs);
    auditState.total=pairs.length;
    for(const pair of pairs){
      yield;
      try{
        const work=compareCopy(root,pair);
        let step=work.next();
        while(!step.done){
          auditState.files=step.value;
          yield;
          step=work.next();
        }
        const proof=step.value;
        copies.push({...pair,...proof,dir:true,reason:move?'':'只读'});
      }catch{auditState.skipped++;}
      auditState.files=0;auditState.checked++;
    }
    auditState.done=true;
  }
  let ticket,cache;
  const offered=new Map();
  function list({path='',copies:review=false,big=false,q='',available=false,sort='size',desc=true,page=0}){
    if(!['size','path','at','count'].includes(sort)||typeof q!=='string'||typeof path!=='string'||!Number.isSafeInteger(page)||page<0)throw Error();
    if(!review&&!big&&(!at||cache?.path!==path))cache={path,rows:folder(path)};
    const search=q.trim().toLowerCase();
    const rows=(review?copies:big?large:cache.rows).filter(r=>(!available||!r.reason)&&
      (review?[r.path,r.group,r.kind,r.retained].join(' '):big?r.path:r.path.split('/').at(-1)).toLowerCase().includes(search));
    rows.sort((a,b)=>(!at&&sort==='size'?Number(b.dir)-Number(a.dir):0)||(desc?-1:1)*(sort==='path'?byName.compare(a.path,b.path):a[sort]-b[sort])||byName.compare(a.path,b.path));
    const items=rows.slice(page*limit,(page+1)*limit);
    for(const item of items){
      offered.set((review?'copy:':'')+item.path,item);
      if(offered.size>3000)offered.delete(offered.keys().next().value);
    }
    return {items,audit:review?{...auditState}:undefined,availableCount:rows.filter(r=>!r.reason).length,total:rows.length,pages:Math.ceil(rows.length/limit),size:big||review?rows.reduce((n,r)=>n+r.size,0):dirs.get(path)?.size};
  }
  function verify(item){
    if(item.retained){
      if(!auditState.done||!copies.includes(item)||item.reason)throw Error();
      const work=compareCopy(root,item);
      let step;
      do{step=work.next();}while(!step.done);
      const {stamp}=step.value;
      if(stamp!==item.stamp)throw Error();
      return stamp;
    }
    const s=check(item.path);
    if(item.reason||item.stamp!==identity(s))throw Error();
    const hash=createHash('sha256');
    const result=walk(item.path,s,hash).next().value;
    if(result.size!==item.size||result.count!==item.count)throw Error();
    return hash.digest('hex');
  }
  function action(input){
    if(input.operation==='workspace-list')return list(input);
    if(input.operation==='workspace-reveal'&&overview.finder&&(offered.has(input.path)||copies.some(r=>r.path===input.path||r.retained===input.path))){
      check(input.path);
      execFileSync('/usr/bin/open',['-R',join(root,input.path)],{timeout:10000});
      return {ok:true};
    }
    if(!move||!at)throw Error();
    if(input.operation==='workspace-preview'){
      const paths=input.paths;
      if(!Array.isArray(paths)||!paths.length||paths.length>limit||new Set(paths).size!==paths.length)throw Error();
      const rows=paths.map((path,i)=>{
        const item=offered.get((input.copies===true?'copy:':'')+path);
        if(!item||input.stamps?.[i]!==item.stamp||paths.some(p=>path.startsWith(p+'/')))throw Error();
        return {item,digest:verify(item)};
      });
      ticket={key:randomUUID(),expires:Date.now()+120000,rows};
      return {ticket:ticket.key,count:rows.length,size:rows.reduce((n,r)=>n+r.item.size,0)};
    }
    if(input.operation==='workspace-trash'&&input.confirmed===true&&ticket&&input.ticket===ticket.key&&Date.now()<ticket.expires){
      const {rows}=ticket;ticket=null;
      for(const r of rows)if(verify(r.item)!==r.digest)throw Error();
      let moved=0;
      for(const {item,digest} of rows){
        try{
          if(rows.length>1&&verify(item)!==digest)break;
          const file=join(root,item.path);
          move(file);
          if(lstatSync(file,{throwIfNoEntry:false}))break;
          subtract(item);moved++;
          if(item.retained)copies.splice(copies.indexOf(item),1);
        }catch{break;}
      }
      cache=null;offered.clear();
      update();
      return {moved,overview,failed:rows.slice(moved).map(r=>r.item.path)};
    }
    throw Error();
  }
  return {overview,action,scan,audit};
}
