import {withRefraction} from './refraction/control';
import {attachNumberField as mountNumberField} from './refraction/drivers.js';
import {NumberField as StandardNumberField} from './controls/inputs';
export type {NumberFieldProps} from './controls/inputs';

export const NumberField = withRefraction<typeof StandardNumberField, number>(StandardNumberField, {
  width:236.0, height:39.1, mount:mountNumberField,
  markup:`<section class="collection"><div class="sample" data-type="NumberField"><h2 class="rf-heading"><label for="amount">数值输入</label></h2><div data-zoom="" class="row"><div class="field well stepper"><button id="minus" class="disc glass" aria-label="减少一分钟"></button><div class="quantity"><div class="counter"><input id="amount" inputmode="numeric" maxlength="2" value="24" aria-label="分钟数" role="spinbutton" aria-valuemin="1" aria-valuemax="99" aria-valuenow="24"><span id="previous" aria-hidden="true"></span></div><span>分钟</span></div><button id="plus" class="disc glass" aria-label="增加一分钟"></button></div></div></div></section><span class="sr" role="status"></span>`,
});
