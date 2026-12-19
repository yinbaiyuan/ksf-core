import {assert} from './workbench-common.js';
import {wallpaperPromptLimit} from './wallpaper-prompts.js';

const caller = {appId:'ksf.workbench.wallpaper'};

// Only expose the SDK operations needed by Appearance. The browser cannot
// choose a caller, attachments, or execution grants.
export async function wallpaperRequest(ai, input) {
  const {method,params} = input ?? {};
  assert(Array.isArray(params),'INVALID_ARGUMENTS','无效的背景请求。');
  const [arg,second] = params;
  switch (method) {
    case 'describe': return ai.describe(caller);
    case 'submit': {
      assert(input.confirm===true,'INVALID_ARGUMENTS','请刷新页面并确认生成背景。');
      assert(typeof arg?.instruction==='string' && arg.instruction.trim() && arg.instruction.length<=wallpaperPromptLimit,
        'INVALID_ARGUMENTS','请填写有效的背景提示词。');
      assert(typeof arg.profileId==='string' && typeof arg.idempotencyKey==='string' &&
        /^[a-f0-9-]{36}$/.test(arg.idempotencyKey),'INVALID_ARGUMENTS','请重新选择背景。');
      return ai.submit(caller,{contractVersion:'ai-task-v1',profileId:arg.profileId,
        idempotencyKey:arg.idempotencyKey,instruction:arg.instruction,inputs:[],
        outputSpec:{format:'image'},generation:{defaults:{}},limits:{maxAttempts:1}});
    }
    case 'lookup': return ai.lookup(caller,arg);
    case 'get': return ai.get(caller,arg);
    case 'readImageChunk': return ai.readImageChunk(caller,arg,second);
    case 'delivery':
      if(arg==='ack')return ai.delivery(caller,'ack',{aiTaskId:second?.aiTaskId,deliveryId:second?.deliveryId});
  }
  assert(false,'INVALID_ARGUMENTS','不支持的背景操作。');
}
