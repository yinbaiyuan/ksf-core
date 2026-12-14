import {withRefraction, type Labels} from './refraction/control';
import {attachSegmented as mountToggleGroup} from './refraction/drivers.js';
import {ToggleGroup as StandardToggleGroup} from './controls/inputs';
export type {ToggleGroupProps, ChoiceOption} from './controls/inputs';

export const ToggleGroup = withRefraction<typeof StandardToggleGroup, number, Labels<3>>(StandardToggleGroup, {
  width:236.0, height:39.1, mount:mountToggleGroup,
  markup:`<section class="collection"><div class="sample" data-type="Segmented"><h2 class="rf-heading" id="segTitle">分段选择</h2><div data-zoom="" class="row"><div class="seg well" role="group" aria-labelledby="segTitle" id="segment"><i class="pill key"></i><div class="segBase"></div><div class="segFront" aria-hidden="true"></div></div></div></div></section><span class="sr" role="status"></span>`,
});
