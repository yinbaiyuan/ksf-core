import {withRefraction, type ProjectRows} from './refraction/control';
import {attachToast as mountToast} from './refraction/drivers.js';
import {Toast as StandardToast} from './feedback/notices';
export {useFeedback} from './feedback/notices';
export type {NoticeProps, FeedbackItem, FeedbackInput, FeedbackDismissReason} from './feedback/notices';

export const Toast = withRefraction<typeof StandardToast, boolean, ProjectRows & { onUndoRecord?: (id: number, archived: boolean) => void }>(StandardToast, {
  width:86, height:32.0, mount:mountToast,
  markup:`<section id="work"><div id="actions"><div class="sample" data-type="Toast"><h2 class="rf-heading">消息提示</h2><button id="openToast" class="glass"><span>归档</span></button></div></div></section><div id="notice" hidden=""><span role="status"></span><button id="undo">撤销</button><button aria-label="关闭消息" id="clearNotice">×</button></div><span class="sr" role="status"></span>`,
});
