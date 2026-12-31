import type {AIResult} from './ai-tasks';

export interface DeliveryReceipt {
  channel?:'http-write';
  aiTaskId:string;
  deliveryId:string;
  status:'pending'|'delivered';
  confirmedAt:string|null;
}
export interface Delivery<T=unknown> extends DeliveryReceipt {
  context:Record<string,unknown>;
  result:AIResult<T>;
}
export interface DeliveryQuery {target?:string;after?:string}
type ReceiverOptions={target:string;intervalMs?:number;onError:(error:unknown,taskId?:string)=>void};

export function deliveryClient(call:<T>(method:string,...params:unknown[])=>Promise<T>){
  const pending=(query:DeliveryQuery={})=>call<DeliveryReceipt[]>('delivery','pending',query);
  // Delivery confirmation is independent of the task event cursor.
  type Listener=(receipt:DeliveryReceipt)=>void;
  const listeners=new Map<string,Set<Listener>>();
  function onDelivered(id:string,listener:Listener){
    const group=listeners.get(id)??new Set<Listener>();
    listeners.set(id,group);
    group.add(listener);
    return ()=>{
      group.delete(listener);
      if(!group.size&&listeners.get(id)===group)listeners.delete(id);
    };
  }
  function notify({aiTaskId,deliveryId,status,confirmedAt}:DeliveryReceipt){
    if(status!=='delivered'||!confirmedAt)return;
    for(const listener of [...(listeners.get(aiTaskId)??[])]){
      // A broken view must not turn a committed receipt into a failed save.
      try{listener({aiTaskId,deliveryId,status,confirmedAt})}
      catch(error){console.error('收稿状态监听失败',error)}
    }
  }
  async function claim<T=unknown>(aiTaskId:string){
    const item=await call<Delivery<T>>('delivery','claim',{aiTaskId});
    if(item.aiTaskId===aiTaskId)notify(item);
    return item;
  }
  async function acknowledge({aiTaskId,deliveryId}:DeliveryReceipt){
    const receipt=await call<DeliveryReceipt>('delivery','ack',{aiTaskId,deliveryId});
    if(receipt.aiTaskId===aiTaskId&&receipt.deliveryId===deliveryId)notify(receipt);
    return receipt;
  }
  // Receiver persistence must use a unique deliveryId. A crash between save and
  // ack can repeat save, but must never generate another business candidate.
  async function receive<T>(id:string,save:(item:Delivery<T>)=>Promise<void>){
    const item=await claim<T>(id);
    if(item.confirmedAt)return item;
    const receipt={...item};
    await save(item);
    return acknowledge(receipt);
  }
  function startReceiver<T>(options:ReceiverOptions,save:(item:Delivery<T>)=>Promise<void>){
    const {target,onError}=options;
    if(typeof target!=='string'||!target.trim()||typeof onError!=='function'||typeof save!=='function')throw Error('请指定后台接收目标及错误处理方法。');
    const delay=options.intervalMs??2000;
    if(!Number.isFinite(delay)||delay<250||delay>2147483647)throw RangeError('检查间隔无效。');
    let stopped=false,timer:ReturnType<typeof setTimeout>|undefined,after:string|undefined;
    async function poll(){
      try{
        const rows=await pending({target,after});
        for(const row of rows){
          if(stopped)return;
          try{await receive(row.aiTaskId,save)}catch(error){onError(error,row.aiTaskId)}
        }
        after=rows.length===50?rows.at(-1)?.aiTaskId:undefined;
      }catch(error){onError(error)}
      finally{if(!stopped)timer=setTimeout(()=>{running=poll()},delay)}
    }
    let running=poll();
    return async()=>{stopped=true;clearTimeout(timer);await running};
  }
  return {pending,claim,acknowledge,receive,startReceiver,onDelivered};
}
