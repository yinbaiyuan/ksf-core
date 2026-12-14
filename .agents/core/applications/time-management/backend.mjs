import path from 'node:path';
import {Application} from './domain/api.mjs';
import {SyncService} from './domain/sync.mjs';
export function activate(context){
 const app=new Application(path.join(context.dataDirectory,'数据'),{services:context.services});
 app.sync=new SyncService(app,{tasks:context.tasks});
 app.automatic.tasks=context.tasks;
 return {startBackground(){app.automatic.start();},call:(method,input)=>app.call(method,input),dispose(){if(app.sync.current||app.automatic.inflight||app.historyRunning)throw Object.assign(Error('同步尚在运行，请等待原作业结束'),{code:'APP_BUSY'});app.automatic.stop();app.repo.store.close?.();}};
}
