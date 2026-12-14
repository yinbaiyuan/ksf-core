/** Strict JSON, canonical digests and local exclusive locks. Node built-ins only. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
export const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
export const sha = b => crypto.createHash('sha256').update(b).digest('hex');
export function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (object(v)) return '{' + Object.keys(v).sort().map(k => JSON.stringify(k)+':'+canonical(v[k])).join(',') + '}';
  if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('Nonfinite number');
  const out=JSON.stringify(v); if(out===undefined)throw new Error('Not a JSON value'); return out;
}
export function strictJson(text, fail = message => new Error(message)) {
  // Parse strings with JSON.parse, but retain object key identity to reject duplicates.
  let i=0; const bad=m=>{throw fail(m);}; const ws=()=>{while(/[\x20\t\r\n]/.test(text[i]||'~'))i++;};
  function string(){const start=i++;while(i<text.length){if(text[i]==='"'){i++;try{return JSON.parse(text.slice(start,i));}catch{bad('Invalid JSON string');}}if(text[i]==='\\')i++;i++;}bad('Unterminated JSON string');}
  function value(depth=0){if(depth>200)bad('JSON nesting limit');ws();let c=text[i];
    if(c==='"')return string();
    if(c==='{'){i++;ws();const out={};const keys=new Set();if(text[i]==='}'){i++;return out;}while(true){ws();if(text[i]!=='"')bad('Expected JSON key');const k=string();if(keys.has(k))bad('Duplicate JSON key: '+k);keys.add(k);ws();if(text[i++]!==':')bad('Expected colon');Object.defineProperty(out,k,{value:value(depth+1),enumerable:true,writable:true,configurable:true});ws();c=text[i++];if(c==='}')return out;if(c!==',')bad('Expected comma');}}
    if(c==='['){i++;ws();const out=[];if(text[i]===']'){i++;return out;}while(true){out.push(value(depth+1));ws();c=text[i++];if(c===']')return out;if(c!==',')bad('Expected comma');}}
    for(const [word,v] of [['true',true],['false',false],['null',null]])if(text.slice(i,i+word.length)===word){i+=word.length;return v;}
    const n=/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(i));if(n){i+=n[0].length;const v=Number(n[0]);if(!Number.isFinite(v))bad('Nonfinite number');if(Number.isInteger(v)&&!Number.isSafeInteger(v))bad('Integer exceeds JavaScript safe range');return v;}
    bad('Invalid JSON value');
  }
  if(typeof text!=='string')bad('JSON text required');const out=value();ws();if(i!==text.length)bad('Trailing JSON content');return out;
}
export function validDay(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.slice(0,4)==='0000')return false;const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s;}
export function validTimestamp(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(s)||!validDay(s.slice(0,10)))return false;const [h,m,sec]=s.slice(11,19).split(':').map(Number);const zone=s.match(/([+-])(\d{2}):(\d{2})$/);return h<24&&m<60&&sec<60&&(!zone||(+zone[2]<24&&+zone[3]<60))&&Number.isFinite(Date.parse(s));}
export function exclusiveLock(lockPath, work, fail=message=>new Error(message)) {
  // mkdir is atomic on supported local filesystems; never steal a live/unknown lock.
  try{fs.mkdirSync(lockPath,{mode:0o700});}catch(e){if(e.code==='EEXIST')throw fail('Another writer is active','BUSY');throw e;}
  let owner;
  try{owner=fs.lstatSync(lockPath);fs.writeFileSync(path.join(lockPath,'owner.json'),JSON.stringify({pid:process.pid,startedAt:new Date().toISOString()}),{flag:'wx',mode:0o600});return work();}
  finally{const current=fs.lstatSync(lockPath);if(owner&&current.ino===owner.ino&&current.dev===owner.dev){const marker=path.join(lockPath,'owner.json');if(fs.existsSync(marker))fs.unlinkSync(marker);fs.rmdirSync(lockPath);}}
}
