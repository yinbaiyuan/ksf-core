/** Public schema catalog and strict request validation. No native access here. */
import {catalog} from './assets.mjs';
import {strictJson, object, canonical, validDay, validTimestamp} from './json_support.mjs';
export const OPS = catalog;
export class InputError extends Error {constructor(message,code='INVALID_INPUT',details){super(message);this.code=code;this.details=details;}}
export function validate(v,schema,p='$') {
  const allowed=typeof schema.type==='string'?[schema.type]:schema.type||[];
  const actual=v===null?'null':Array.isArray(v)?'array':typeof v==='number'?(Number.isInteger(v)?'integer':'number'):typeof v;
  if(allowed.length&&!allowed.includes(actual)&&!(actual==='integer'&&allowed.includes('number')))throw new InputError(p+': expected '+allowed.join('/'));
  if(v===null)return;
  if(schema.enum&&!schema.enum.includes(v))throw new InputError(p+': value outside enum');
  if(typeof v==='string'){
    if([...v].length<(schema.minLength||0))throw new InputError(p+': empty string is not allowed');
    if(schema.format==='date-time'&&!validTimestamp(v))throw new InputError(p+': use ISO 8601 date-time with UTC offset');
    if(schema.format==='date'&&!validDay(v))throw new InputError(p+': use a valid local calendar date YYYY-MM-DD');
  }
  if(typeof v==='number'&&(!Number.isFinite(v)||(Number.isInteger(v)&&!Number.isSafeInteger(v))||v<(schema.minimum??v)||v>(schema.maximum??v)))throw new InputError(p+': number outside range');
  if(Array.isArray(v)){
    if(v.length<(schema.minItems||0)||v.length>(schema.maxItems??v.length))throw new InputError(p+': invalid array length');
    v.forEach((x,i)=>validate(x,schema.items||{},p+'['+i+']'));
    if(schema.uniqueItems&&new Set(v.map(canonical)).size!==v.length)throw new InputError(p+': duplicate values');
  }
  if(object(v)){
    for(const k of schema.required||[])if(!Object.hasOwn(v,k))throw new InputError(p+'.'+k+': required');
    for(const [k,x] of Object.entries(v))if(Object.hasOwn(schema.properties||{},k))validate(x,schema.properties[k],p+'.'+k);else if(schema.additionalProperties===false)throw new InputError(p+'.'+k+': unknown field');
  }
}
export function validateRequest(request){
  validate(request,{type:'object',properties:{op:{type:'string',minLength:1},args:{type:'object'},dryRun:{type:'boolean'}},required:['op'],additionalProperties:false});
  const {op}=request;if(!Object.hasOwn(OPS,op)||!OPS[op].supported)throw new InputError('Unsupported operation: '+op,'UNSUPPORTED_CAPABILITY');
  const args=request.args||{};validate(args,OPS[op].schema,'$.args');const domain=op.split('.')[0],filter=args.filter||{};
  const statuses={tasks:['Blocked','Available','Next','Completed','DueSoon','Overdue','Dropped'],projects:['Active','OnHold','Done','Dropped'],folders:['Active','Dropped'],tags:['Active','OnHold','Dropped']};
  const fd=domain==='reviews'||(domain==='views'&&args.source==='review')?'projects':domain==='views'?'tasks':domain;
  if(filter.status?.some(s=>!statuses[fd]?.includes(s)))throw new InputError('Unknown status for '+fd);
  if(Object.keys(filter).some(k=>/(Before|After)$/.test(k)&&filter[k]===null))throw new InputError('Date bounds in filters cannot be null');
  if(['folders','tags'].includes(fd)){
    if(Object.keys(filter).some(k=>!['text','name','exactName','parentId','folderId','status'].includes(k)))throw new InputError('Task-only filter used for '+fd);
    if(fd==='tags'&&Object.hasOwn(filter,'folderId'))throw new InputError('Tags do not belong to folders');
  }
  if(op==='views.get'&&args.from&&args.to&&Date.parse(args.from)>=Date.parse(args.to))throw new InputError('from must precede to');
  if(op==='batch'){
    const seen=new Set();for(const item of args.items){validateRequest(item);if(item.op.startsWith('organization.'))throw new InputError('Organization plans use their own preflight; execute individually');if(item.op==='batch'||!OPS[item.op].mutates)throw new InputError('Batch accepts independent writes only');const id=item.args.id;if(id&&seen.has(id))throw new InputError('One batch cannot write the same ID twice; use one patch or separate calls');if(id)seen.add(id);}
  }
  return structuredClone(request);
}
