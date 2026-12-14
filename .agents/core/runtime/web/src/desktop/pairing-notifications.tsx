import {NotificationCenter} from '../internal-ui/desktop';
import {useEffect,useState} from 'react';
import {createWorkbenchClient} from '../apps/request-client';
import './pairing-notifications.css';
import {watchDesktopStatus,type Pairing as Request} from './desktop-status';
const client=createWorkbenchClient();
export function PairingNotifications(){
 const [requests,setRequests]=useState<Request[]>([]),[busy,setBusy]=useState(''),[error,setError]=useState('');
 useEffect(()=>{
  let serial=0;
  const stop=watchDesktopStatus(status=>{
   const current=++serial;
   const apply=(rows:Request[])=>{if(current===serial)setRequests(prev=>JSON.stringify(prev)===JSON.stringify(rows)?prev:rows);};
   if(status?.pairings)apply(status.pairings);
   else void client.request<Request[]>('/api/communication/pairings').then(apply,()=>{});
  });
  return ()=>{serial++;stop();};
 },[]);
 const pending=requests.filter(r=>r.direction==='incoming'&&['pending','accepting','confirming'].includes(r.status));
 async function answer(requestId:string,accept:boolean){setBusy(requestId);setError('');try{await client.request('/api/communication/pairing.answer',{requestId,accept});setRequests(rows=>rows.filter(r=>r.requestId!==requestId));}catch(e){setError((e as Error).message);}finally{setBusy('');}}
 if(!pending.length)return null;
 return <NotificationCenter showHeading={false} records={pending.map(item=>({id:item.requestId,title:item.name}))} className="ksf-pairing-notifications" aria-label="待处理配对请求" aria-live="polite"><h2>新的配对请求</h2>{pending.map(r=><article key={r.requestId}><strong>{r.name}</strong><span>{r.host} · {r.appName??'应用通信'}</span><small>核对码 {r.code}。同意后允许此应用收发消息、附件和后台收件。</small><div><button disabled={!!busy||r.status!=='pending'} onClick={()=>void answer(r.requestId,false)}>拒绝</button><button className="ksf-pairing-accept" disabled={!!busy} onClick={()=>void answer(r.requestId,true)}>{busy===r.requestId?'处理中…':r.status==='pending'?'同意配对':'重试确认'}</button></div></article>)}{error&&<p role="alert">{error}</p>}</NotificationCenter>;
}
