import {request} from '../apps/client';
export const storage=<T,>(operation:string,input:object={})=>request<T>('/api/runtime/storage',{operation,...input});
export function size(n:number){
  if(n<1024)return n+' B';
  const i=n>=2**30?3:n>=2**20?2:1;
  return (n/1024**i).toFixed(i===3?2:1)+' '+['B','KiB','MiB','GiB'][i];
}
export function time(t:number){
  const d=new Date(t),pad=(n:number)=>String(n).padStart(2,'0');
  return d.getFullYear()+'/'+pad(d.getMonth()+1)+'/'+pad(d.getDate())+' '+pad(d.getHours())+':'+pad(d.getMinutes());
}
