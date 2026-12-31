// The fsynced task file is the commit log. SQLite may lag a file after a crash,
// never the other way round. Delivery acknowledgements live only in SQLite.
import {join} from 'node:path';
import {lstat} from 'node:fs/promises';
import {sha256,canonical,requireAI} from './schema.js';
import {atomicJSON,readJSON,snapshotDigest} from './store.js';

const keyOf=key=>sha256(JSON.stringify(key));
const check=(ok,message)=>requireAI(ok,'AI_STORAGE_INVALID',message);
const pendingExit=t=>Number(t.attempts.at(-1)?.stopConfirmed===false);
const sessionKey=(app,id)=>canonical([app,id]);
export async function openTaskIndex(store,verifyLinks){
  const {DatabaseSync}=await import('node:sqlite');
  const path=join(store.home,'index.sqlite'),marker=join(store.home,'index-v1.json');
  const absent=Symbol('missing marker');
  const markerValue=await readJSON(marker,absent);
  const stamp=markerValue===absent?undefined:markerValue;
  check(stamp===undefined||(stamp?.version===1&&typeof stamp.identity==='string'&&/^[a-f0-9]{32}$/.test(stamp.identity)),
    '任务库身份标记损坏，请恢复同批备份。');
  const stat=await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;return null});
  check(stat?stat.isFile():!stamp,'任务索引丢失或无效，请恢复同批备份。');
  check(stamp || !store.damagedResults.size,'迁移前请先修复损坏的结果。');
  await verifyLinks({migrating:!stamp});
  const db=new DatabaseSync(path);
  const damaged=new Set(),acks=new Map();
  const missing=new Set();
  function transaction(fn){
    db.exec('BEGIN IMMEDIATE');
    try{fn();db.exec('COMMIT')}
    catch(error){if(db.isTransaction)db.exec('ROLLBACK');throw error}
  }
  try{
    db.exec('PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000');
    const version=db.prepare('PRAGMA user_version').get().user_version;
    check((version===2||version===1||(!stamp&&version===0))&&db.prepare('PRAGMA quick_check').get().quick_check==='ok','任务索引版本或校验异常。');
    if(!version)transaction(()=>db.exec(`
      CREATE TABLE tasks(id TEXT PRIMARY KEY,app TEXT NOT NULL,biz TEXT NOT NULL,digest TEXT NOT NULL,
        session TEXT,turn INTEGER,snapshot TEXT,status TEXT NOT NULL,revision INTEGER NOT NULL,
        attempt TEXT,result TEXT,UNIQUE(app,biz));
      CREATE INDEX history ON tasks(app,session,turn);
      CREATE TABLE receipts(task TEXT PRIMARY KEY REFERENCES tasks(id),delivery TEXT UNIQUE NOT NULL,confirmed TEXT NOT NULL);
      CREATE TABLE pauses(pool TEXT PRIMARY KEY,reason TEXT,until_ms INTEGER,refusals INTEGER);
      CREATE TABLE identity(value TEXT NOT NULL);
      INSERT INTO identity VALUES(lower(hex(randomblob(16))));
      PRAGMA user_version=1;`));
    const identity=db.prepare('SELECT value FROM identity').get().value;
    check(!stamp||(stamp.version===1&&stamp.identity===identity),'任务库与索引标识不一致。');
    let upsert;
    const prepareWrites=()=>db.prepare(`INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET status=excluded.status,revision=excluded.revision,
      attempt=excluded.attempt,result=excluded.result,exit_pending=excluded.exit_pending`);
    const putPause=db.prepare('INSERT OR REPLACE INTO pauses VALUES(?,?,?,?)');
    const clearPause=db.prepare('DELETE FROM pauses WHERE pool=?');
    function write(t){
      upsert.run(t.aiTaskId,t.appId,keyOf(t.request.idempotencyKey),t.requestDigest,
        t.builder?.sessionId??null,t.builder?.turn??null,t.builder?.snapshotId??null,
        t.status,t.revision,t.attempts.at(-1)?.attemptId??null,t.output?.artifacts[0]?.sha256??null,
        t.snapshotDigest??snapshotDigest(t),pendingExit(t));
      if(t.poolUpdate?.revision===t.revision){
        const update=t.poolUpdate.change;
        if(update.refusals)putPause.run(update.pool,update.reason,update.until_ms,update.refusals);
        else clearPause.run(update.pool);
      }
    }
    // After a failed commit, leave all later completions in the file log.
    // Otherwise replaying the first gap could overwrite a newer pool decision.
    let writeFailure;
    function save(t){
      if(writeFailure)throw writeFailure;
      try{
        if(t.poolUpdate?.revision===t.revision)transaction(()=>write(t));
        else write(t);
      }catch(error){writeFailure=error;throw error}
    }
    transaction(()=>{
      if(version<2)db.exec(`
        ALTER TABLE tasks ADD COLUMN execution_digest TEXT;
        ALTER TABLE tasks ADD COLUMN exit_pending INTEGER;
        PRAGMA user_version=2;`);
      upsert=prepareWrites();
      const backfill=db.prepare('UPDATE tasks SET execution_digest=?,exit_pending=? WHERE id=?');
      const known=new Map();
      for(const row of db.prepare('SELECT * FROM tasks').all()){
        known.set(row.id,row);
        const t=store.tasks.get(row.id);
        if(!t){
          if(version<2&&row.status==='succeeded')backfill.run('legacy-missing',0,row.id);
          missing.add(canonical([row.app,row.biz]));
          if(row.session)damaged.add(sessionKey(row.app,row.session));
          check(row.status==='succeeded'||(['failed','cancelled'].includes(row.status)&&row.exit_pending===0),'在途任务记录缺失，请先恢复原件。');
          continue;
        }
        const digest=snapshotDigest(t);
        if(version<2||(row.execution_digest==='legacy-missing'&&row.status==='succeeded'))backfill.run(digest,pendingExit(t),row.id);
        else check(row.execution_digest===digest &&
          (row.revision<t.revision||row.exit_pending===pendingExit(t)),
          '任务执行快照或退出状态与索引冲突。');
        check(row.app===t.appId&&row.biz===keyOf(t.request.idempotencyKey)&&row.digest===t.requestDigest
          &&row.revision<=t.revision&&row.session===(t.builder?.sessionId??null)
          &&row.snapshot===(t.builder?.snapshotId??null)
          &&(!row.result||row.result===t.output?.artifacts[0]?.sha256)
          &&(row.attempt===null||t.attempts.some(a=>a.attemptId===row.attempt))
          &&(row.revision<t.revision||(row.status===t.status&&row.attempt===(t.attempts.at(-1)?.attemptId??null))),'任务身份、版本或结果与索引冲突。');
        if(row.turn!==(t.builder?.turn??null))damaged.add(sessionKey(row.app,row.session));
      }
      for (const id of store.damagedResults) {
        const row = known.get(id);
        check(row?.status === 'succeeded' && row.result && !row.exit_pending, '缺少已确认的历史结果索引。');
        if (row.session) damaged.add(sessionKey(row.app,row.session));
      }
      const pending=[...store.tasks.values()].filter(t=>known.get(t.aiTaskId)?.revision!==t.revision);
      // Only the final writer can have unindexed changes. Its state lock
      // gives deterministic ordering even if all completions share a timestamp.
      pending.sort((a,b)=>(a.poolUpdate?.order??0)-(b.poolUpdate?.order??0));
      for(const t of pending)write(t);
      check(db.prepare('PRAGMA foreign_key_check').all().length===0,'存在无任务的交付回执。');
      for(const row of db.prepare('SELECT * FROM receipts').all()){
        const t=store.tasks.get(row.task);
        check(Number.isFinite(Date.parse(row.confirmed))&&(!t||(t.status==='succeeded'&&row.delivery===deliveryId(t))),
          '交付回执与任务结果不匹配。');
        acks.set(row.task,row.confirmed);
      }
    });
    if(!stamp)await atomicJSON(marker,{version:1,identity});
    const lookup = db.prepare('SELECT id FROM tasks WHERE app=? AND biz=?');
    return {
      lookup:(app,key)=>store.tasks.get(lookup.get(app,keyOf(key))?.id),
      save,close:()=>db.close(),
      incomplete:missing.size>0 || store.damagedResults.size>0,
      missing:(app,key)=>missing.has(canonical([app,keyOf(key)])),
      complete:(app,id)=>!damaged.has(sessionKey(app,id)),
      confirmed:id=>acks.get(id),
      acknowledge(t,at){
        if(acks.has(t.aiTaskId))return;
        db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(t.aiTaskId,deliveryId(t),at);
        acks.set(t.aiTaskId,at);
      },
      pauses:()=>db.prepare('SELECT * FROM pauses').all(),
    };
  }catch(error){db.close();throw error}
}
export function deliveryId(task){
  return sha256(canonical([task.appId,task.aiTaskId,task.output.artifacts[0].sha256]));
}
