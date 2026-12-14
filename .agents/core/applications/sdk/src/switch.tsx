import {withRefraction, type Labels} from './refraction/control';
import {attachSwitch as mountSwitch} from './refraction/drivers.js';
import {Switch as StandardSwitch} from './controls/inputs';
export type {SwitchProps} from './controls/inputs';

export const Switch = withRefraction<typeof StandardSwitch, boolean[], Labels<2>>(StandardSwitch, {
  width:180.18, height:82.68, mount:mountSwitch,
  markup:`<section class="first"><div class="sample" data-type="Switch"><h2 class="rf-heading">开关</h2><div data-zoom="" class="toggles"><label class="switch"><span>自动保存</span><input id="autosave" type="checkbox" role="switch" checked=""><span class="rail well"><i></i></span></label><label class="switch"><span>消息提醒</span><input id="notify" type="checkbox" role="switch"><span class="rail well"><i></i></span></label></div></div></section><span class="sr" role="status"></span>`,
});
