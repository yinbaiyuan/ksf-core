import {withRefraction} from './refraction/control';
import {attachProgress as mountProgress} from './refraction/drivers.js';
import {Progress as StandardProgress} from './feedback/feedback-controls';
export type {ProgressProps} from './feedback/feedback-controls';

export const Progress = withRefraction<typeof StandardProgress, number>(StandardProgress, {
  width:236, height:39.0, mount:mountProgress,
  markup:`<section id="adjust"><div class="sample" data-type="Progress"><h2 class="rf-heading">进度条</h2><div data-zoom="" class="row"><button id="advance"><span id="meter" role="progressbar" aria-label="生成进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="68"><i></i></span><b>68%</b></button></div></div></section><span class="sr" role="status"></span>`,
});
