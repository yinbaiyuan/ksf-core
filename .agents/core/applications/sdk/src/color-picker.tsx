import {withRefraction} from './refraction/control';
import {attachColorPicker as mountColorPicker} from './refraction/drivers.js';
import {ColorPicker as StandardColorPicker} from './controls/color-picker-control';
export type {ColorPickerProps} from './controls/color-picker-control';

export const ColorPicker = withRefraction<typeof StandardColorPicker, number>(StandardColorPicker, {
  width:236, height:39.0, mount:mountColorPicker,
  markup:`<section id="adjust"><div class="sample" data-type="ColorPicker"><h2 class="rf-heading" id="colorTitle">颜色选择</h2><div data-zoom="" class="row"><div id="swatch" role="group" aria-labelledby="colorTitle"></div></div></div></section><span class="sr" role="status"></span>`,
});
