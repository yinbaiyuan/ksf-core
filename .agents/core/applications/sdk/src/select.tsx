import {withRefraction, type Labels} from './refraction/control';
import {attachSelect as mountSelect} from './refraction/drivers.js';
import {Select as StandardSelect} from './controls/inputs';
export type {SelectProps, ChoiceOption} from './controls/inputs';

export const Select = withRefraction<typeof StandardSelect, number, Labels<4>>(StandardSelect, {
  width:236.0, height:39.1, mount:mountSelect,
  markup:`<section class="collection"><div class="sample selectSample" data-type="Select"><h2 class="rf-heading" id="selectTitle">下拉选择</h2><div data-zoom="" class="row"><button id="select" class="field glass" aria-haspopup="listbox" aria-expanded="false" aria-controls="options" aria-labelledby="selectTitle selection"><span id="selection">项目成员</span></button><div id="options" role="listbox" aria-labelledby="selectTitle" class="glass" hidden=""></div></div></div></section><span class="sr" role="status"></span>`,
});
