import type {CloseGuard} from '../../../../applications/sdk/src/application-session';
import type {ReloadParticipant} from './reload-model';
const entries=new Map<string,ReloadParticipant>(),listeners=new Set<()=>void>();
export const reloadParticipants={list:()=>[...entries.values()],subscribe:(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};},register:(entry:ReloadParticipant)=>{entries.set(entry.id,entry);for(const listener of listeners)listener();let disposed=false;return()=>{if(disposed)return;disposed=true;if(entries.get(entry.id)===entry){entries.delete(entry.id);for(const listener of listeners)listener();}};}};
/** Ordinary close permission does not imply that an unknown legacy view can be reconstructed. */
export function createReloadParticipant(options:{id:string;name:string;kind?:'window'|'card';isAlive:()=>boolean;guards:()=>readonly CloseGuard[];legacyCount:()=>number}):ReloadParticipant{
 return {id:options.id,name:options.name,prepare:async request=>{
  if(request.signal?.aborted)return {status:'cancelled'};
  if(!options.isAlive())return {status:'failed',message:'应用仍在启动或已失效，请保留当前页面。'};
  const guards=[...options.guards()];
  if(!guards.length||options.legacyCount())return {status:'failed',message:options.kind==='card'
    ?'此卡片版本不支持安全重载。请继续使用当前页面，保存工作后在新标签页打开工作台。'
    :'此版本不支持安全重载。请保存内容并关闭该窗口后重试。'};
  const validations:(()=>boolean)[]=[];
  for(const guard of guards){const result=await guard(request);if(request.signal?.aborted)return {status:'cancelled'};if(result?.status==='cancelled'||result?.status==='failed')return result;if(result?.status!=='ready'||typeof result.validate!=='function')return {status:'failed',message:'应用尚未提供可核对的重载准备令牌。'};validations.push(result.validate);}
  return {status:'ready',validate:()=>{const current=options.guards();return !request.signal?.aborted&&options.isAlive()&&!options.legacyCount()&&current.length===guards.length&&guards.every((guard,index)=>current[index]===guard)&&validations.every(validate=>validate()===true);}};
 }};
}
