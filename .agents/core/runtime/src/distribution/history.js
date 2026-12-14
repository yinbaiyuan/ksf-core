import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {constants,existsSync} from 'node:fs';
import {copyFile,lstat,mkdir,mkdtemp,realpath,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {readJSON,checkedPath,readRegular} from './files.js';

const run=promisify(execFile);
const script=fileURLToPath(new URL('../../tools/core-history.py',import.meta.url));
const base='.agents/runtime-data/core-history';
const policyPath=base+'/automatic.json';
const trash=path=>run('/usr/bin/trash',['-s',path]);

// A retired Core can be the only copy of local edits. Give Trash a full
// independently verifiable archive, including blocks still in use by KSF.
async function preserveArchive(root,row,sendToTrash,checkPolicy){
  const name=row.key+'.json';
  const raw=readRegular(root,base+'/'+name);
  if(createHash('sha256').update(raw).digest('hex')!==row.stamp)throw Error('Archive changed');
  const record=JSON.parse(raw);
  const parent=await mkdtemp(join(await realpath(tmpdir()),'ksf-history-'));
  const dest=join(parent,'KSF-Core-'+row.key);
  try{
    await mkdir(dest,{mode:0o700});
    await writeFile(join(dest,name),raw,{flag:'wx',mode:0o600});
    await copyFile(script,join(dest,'restore.py'),constants.COPYFILE_EXCL);
    const dirs=new Set();
    for(const hash of new Set(record.blocks)){
      const prefix=hash.slice(0,2);
      if(!dirs.has(prefix)){
        await mkdir(join(dest,'blocks',prefix),{recursive:true,mode:0o700});
        dirs.add(prefix);
      }
      const rel='blocks/'+prefix+'/'+hash+'.zst';
      await copyFile(checkedPath(root,base+'/'+rel),join(dest,rel),
        constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE);
    }
    const {stdout}=await run('python3',['-I','-B',script,'verify',row.key,'--base',dest],{cwd:root});
    if(stdout.trim()!==record.sha256)throw Error('Archive verification failed');
    checkPolicy();
    await sendToTrash(dest);
    const left=await lstat(dest).catch(error=>{
      if(error.code!=='ENOENT')throw error;
    });
    if(left)throw Error('Archive not moved');
    checkPolicy();
  }finally{
    await rm(parent,{recursive:true,force:true});
  }
}

// Called after commitCandidate releases the application lock. Never turn a
// successful upgrade into a failed transaction if optional archiving fails.
export async function afterUpgrade(root, result, sendToTrash=trash) {
  if(process.platform!=='darwin'||!result.changed||!result.retention?.warnings?.length)return result;
  try {
    const policy=readJSON(root,policyPath,true);
    if(policy?.schemaVersion!==1 || policy.enabled!==true)return result;
    const keep=policy.keepAutomatic;
    const rotate=Number.isSafeInteger(keep)&&keep>=1;
    for(const warning of result.retention.warnings){
      if(warning.reason!=='source-not-preserved')continue;
      const match=/^\.agents\/runtime-data\/system\/backups\/(\d{13}-[a-f0-9-]{36})\/old-core$/.exec(warning.path);
      if(!match || match[1]===result.backup)continue;
      const receipt=readJSON(root,warning.path.replace(/old-core$/,'retention.json'),true);
      if(receipt?.rollbackRetired!==true||receipt.reason!=='superseded-official-rollback')continue;
      checkedPath(root,warning.path);
      const args=['-I','-B',script,'compact',match[1]];
      if(rotate)args.push('--automatic');
      const {stdout}=await run('python3',args,{cwd:root,maxBuffer:65536});
      if(stdout.trim().endsWith(match[1]+' archived')) {
        result.retention.archived=match[1];
        result.retention.warnings=result.retention.warnings.filter(w=>w!==warning);
        if(rotate&&!result.retention.errors?.length){
          const {rotateCoreHistory}=await import('../services/storage-browser.js');
          const checkPolicy=()=>{
            const now=readJSON(root,policyPath);
            if(now.schemaVersion!==1||now.enabled!==true||now.keepAutomatic!==keep)
              throw Error('History policy changed');
            const live='.agents/runtime-data/system/backups/'+result.backup;
            if(!/^\d{13}-[a-f0-9-]{36}$/.test(result.backup)||
              readRegular(root,live+'/committed').toString().trim()!==result.backup||
              existsSync(checkedPath(root,live+'/retention.json'))||
              !readRegular(root,live+'/old-core/manifest.yaml').length)
              throw Error('Current rollback unavailable');
          };
          let previous;
          const outcome=await rotateCoreHistory(root,match[1],keep,async row=>{
            if(row.key===result.backup)throw Error('Current rollback');
            checkPolicy();
            await preserveArchive(root,row,sendToTrash,checkPolicy);
            previous=row.key;
          });
          if(outcome?.incomplete)throw Error('Incomplete history rotation');
          if(outcome?.removed===1)result.retention.trashedArchive=previous;
        }
      }
      break;
    }
  } catch(error) {
    result.retention.warnings.push({reason:'history-check-required',code:error.code??'HISTORY_UNAVAILABLE'});
  }
  return result;
}
