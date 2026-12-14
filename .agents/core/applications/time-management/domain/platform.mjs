import {need} from './dates.mjs';

export function omniFocusAvailability(platform=process.platform){
 return {available:platform==='darwin',platform,reason:platform==='darwin'?null:'OmniFocus 同步仅适用于 macOS；本地任务管理仍可正常使用。'};
}
export function requireOmniFocus(platform=process.platform){
 const availability=omniFocusAvailability(platform);
 need(availability.available,availability.reason,'UNSUPPORTED_PLATFORM');
}
