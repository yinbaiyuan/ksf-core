// Historical rehearsal layouts only. The retained side is never a removal target.
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {closeSync,constants,fstatSync,lstatSync,openSync,readdirSync,readlinkSync,readSync} from 'node:fs';

const base='.agents/runtime-data/';
const age=48*3600000;
const protectedName=/^(?:\.git|\.ksf-local|user-data|core-history|\.keep|\.lock|transaction|backups|preimage|protected-backup)$|\.keep$/i;
const oneLevel=/^\.agents\/core\/(?:runtime\/(?:packages|web\/(?:node_modules|\.impeccable))|applications\/[\w.-]+\/node_modules)$/;
const label=path=>path.endsWith('/packages')?'运行环境安装包':path.endsWith('/.impeccable')?'界面设计素材':
  path.endsWith('/node_modules')?'工程依赖':'升级草稿';

// Use the scan's physical directory inventory, never caller-provided source or destination paths.
export function copyPairs(dirs){
  const pairs=[],families=new Map(),rollouts=new Map();
  const add=(trial,keep,group)=>{
    if(!dirs.has(base+trial)||!dirs.has(base+keep))return;
    pairs.push({trial:base+trial,keep:base+keep,group});
  };
  for(const path of dirs.keys()){
    if(!path.startsWith(base))continue;
    const rel=path.slice(base.length);
    let m;
    if((m=rel.match(/^(daily-upgrade-[\d.]+)\/(\d{8})-work\/draft$/))){
      add(rel,m[1]+'/'+m[2]+'-before/snapshot','升级演练');
    }else if((m=rel.match(/^(m\d+)-rollout\/\d{8}-[\d.]+\/preimage$/))){
      const refs=rollouts.get(m[1])??[];
      refs.push(rel);rollouts.set(m[1],refs);
    }else if((m=rel.match(/^(m\d+-ui-\d{8}\/visual-bench\/candidate-r)(\d+)\/workspace$/))||
             (m=rel.match(/^(maintenance\/[\w-]+-implementation-\d{8}\/final-source)(?:-(\d+))?$/))){
      const family=families.get(m[1])??[];
      family.push({rel,version:Number(m[2]??1)});families.set(m[1],family);
    }else if((m=rel.match(/^(maintenance\/[\w-]+-gates-[\w-]+)\/source-isolated-(\d+)$/))){
      add(rel,m[1]+'/source-corrected-'+m[2],'验收测试');
    }
  }
  for(const [key,refs] of rollouts)if(refs.length===1)add(key+'-candidate/original-restore-probe',refs[0],'恢复演练');
  for(const family of families.values()){
    family.sort((a,b)=>b.version-a.version);
    for(const item of family.slice(1))add(item.rel,family[0].rel,'验收测试');
  }
  const result=[];
  for(const [path,info] of dirs){
    if(info.size<8*2**20||!path.startsWith(base))continue;
    const pair=pairs.find(p=>path.startsWith(p.trial+'/'));
    if(!pair)continue;
    const suffix=path.slice(pair.trial.length+1);
    const draft=pair.group==='升级演练'&&/^(?:项目|知识|档案\/项目历史资料\/[^/]+\/[^/]+\/资料\/(?:交付\/[^/]+|验收|维护))$/.test(suffix);
    if(!draft&&!oneLevel.test(suffix))continue;
    const retained=pair.keep+'/'+suffix;
    if(!dirs.has(retained))continue;
    result.push({path,retained,trial:pair.trial,group:pair.group,kind:label(path),size:info.size,count:info.count});
  }
  return result.sort((a,b)=>b.size-a.size);
}

const stamp=s=>[s.dev,s.ino,s.mode,s.size,s.mtimeMs,s.ctimeMs,s.nlink].join(':');
function requireMatch(ok){if(!ok)throw Error('COPY_CHANGED');}
function fileHash(file,s,buf){
  const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    requireMatch(stamp(fstatSync(fd))===stamp(s));
    const hash=createHash('sha256');
    let n;
    while((n=readSync(fd,buf,0,buf.length,null)))hash.update(buf.subarray(0,n));
    requireMatch(stamp(fstatSync(fd))===stamp(s));
    return hash.digest('hex');
  }finally{closeSync(fd);}
}

// Rebuild the entire proof at preview and before moving. No comparison follows a link.
export function* compareCopy(root,pair,now=Date.now()){
  const dev=lstatSync(root).dev,proof=createHash('sha256'),buffer=Buffer.allocUnsafe(256*1024);
  const cutoff=now-age;
  let size=0,count=0,at=0;
  function chain(path,source=false){
    let current=root;
    for(const name of path.split('/')){
      requireMatch(name&&name!=='.'&&name!=='..'&&!name.includes('\\')&&(!protectedName.test(name)||(source&&name==='preimage')));
      current=join(current,name);
      const stat=lstatSync(current);
      requireMatch(stat.dev===dev&&stat.isDirectory());
      proof.update(JSON.stringify([name,stat.ino]));
      if(current===join(root,'.agents')||current===join(root,'.agents','runtime-data'))continue;
      for(const flag of ['.git','.keep','.lock'])requireMatch(!lstatSync(join(current,flag),{throwIfNoEntry:false}));
    }
    return current;
  }
  function* compare(a,b,rel){
    if(count&&count%500===0){
      yield count;
      // Check both parent chains again before continuing after a pause.
      for(const prefix of [pair.path,pair.retained]){
        let current=root;
        for(const part of (prefix+rel).split('/').slice(0,-1)){
          current=join(current,part);
          const stat=lstatSync(current);
          requireMatch(stat.dev===dev&&stat.isDirectory());
        }
      }
    }
    const left=lstatSync(a),right=lstatSync(b);
    requireMatch(left.dev===dev&&right.dev===dev&&left.ino!==right.ino&&left.mode===right.mode&&left.mtimeMs<=cutoff);
    proof.update(JSON.stringify([rel,stamp(left),stamp(right)]));
    size+=left.blocks*512;count++;at=Math.max(at,left.mtimeMs);
    if(left.isDirectory()){
      const names=readdirSync(a).sort(),other=readdirSync(b).sort();
      requireMatch(names.length===other.length);
      for(const [i,name] of names.entries()){
        requireMatch(name===other[i]&&name!=='.agents'&&!protectedName.test(name)&&!name.includes('\uFFFD'));
        yield* compare(join(a,name),join(b,name),rel+'/'+name);
      }
    }else if(left.isSymbolicLink()){
      requireMatch(a.includes('/node_modules/')&&readlinkSync(a,{encoding:'buffer'}).equals(readlinkSync(b,{encoding:'buffer'})));
    }else{
      requireMatch(left.isFile()&&left.nlink===1&&right.nlink===1&&left.size===right.size);
      const digest=fileHash(a,left,buffer);
      requireMatch(digest===fileHash(b,right,buffer));
      proof.update(digest);
    }
    requireMatch(stamp(left)===stamp(lstatSync(a))&&stamp(right)===stamp(lstatSync(b)));
  }
  function idle(){
    // Do not inspect or move a registered runtime or a rehearsal that started a service.
    let folder=join(root,pair.trial);
    for(const part of ['.agents','runtime-data']){
      folder=join(folder,part);
      const stat=lstatSync(folder,{throwIfNoEntry:false});
      if(!stat)return;
      requireMatch(stat.isDirectory()&&stat.dev===dev);
    }
    for(const flag of ['service','system','applications','chat-state']){
      requireMatch(!lstatSync(join(folder,flag),{throwIfNoEntry:false}));
    }
  }
  const target=chain(pair.path),retained=chain(pair.retained,true);
  idle();
  yield* compare(target,retained,'');
  chain(pair.path);chain(pair.retained,true);idle();
  requireMatch(size===pair.size&&count-1===pair.count);
  return {stamp:proof.digest('hex'),at};
}
