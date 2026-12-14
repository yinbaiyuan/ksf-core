import {withRefraction} from './refraction/control';
import {attachTimePicker as mountTimePicker} from './refraction/drivers.js';
import {TimePicker as StandardTimePicker} from './date/date-controls';
export type {TimePickerProps} from './date/date-controls';

export const TimePicker = withRefraction<typeof StandardTimePicker, string>(StandardTimePicker, {
  width:236, height:39.0, mount:mountTimePicker,
  markup:`<section id="adjust"><div class="sample" data-type="TimePicker"><h2 class="rf-heading" id="timeTitle">时间选择</h2><div data-zoom="" class="row"><div class="picktime well" role="group" aria-labelledby="timeTitle"><button id="hour" aria-label="小时" aria-expanded="false" aria-haspopup="listbox">02</button><span>:</span><button id="minute" aria-label="分钟" aria-expanded="false" aria-haspopup="listbox">30</button><i></i><button id="meridian">下午</button><div id="timeList" class="floating" hidden="" role="listbox"></div></div></div></div></section><span class="sr" role="status"></span>`,
});
