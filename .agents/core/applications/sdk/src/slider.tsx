import {withRefraction} from './refraction/control';
import {attachSlider as mountSlider} from './refraction/drivers.js';
import {Slider as StandardSlider} from './controls/inputs';
export {RangeSlider} from './controls/inputs';
export type {SliderProps, RangeSliderProps, SliderMark} from './controls/inputs';

export const Slider = withRefraction<typeof StandardSlider, number>(StandardSlider, {
  width:407, height:78.44, mount:mountSlider,
  markup:`<section class="first"><div class="sample" data-type="Slider"><h2 class="rf-heading" id="levelTitle">滑块</h2><div data-zoom="" class="level glass" id="ruler"><output for="level" aria-hidden="true"><span id="readout">68</span><small>%</small></output><div class="scale"><div id="ticks" aria-hidden="true"></div><div class="track"><div id="bar"></div></div><div class="marks" aria-hidden="true"><i>0</i><i>25</i><i>50</i><i>75</i><i>100</i></div><div id="handle" aria-hidden="true" class="key"><i></i></div><input id="level" type="range" min="0" max="100" value="68" aria-labelledby="levelTitle"></div></div></div></section><span class="sr" role="status"></span>`,
});
