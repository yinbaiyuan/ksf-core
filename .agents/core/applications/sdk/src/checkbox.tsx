import {withRefraction, type Labels} from './refraction/control';
import {attachChoices as mountCheckbox} from './refraction/drivers.js';
import {Checkbox as StandardCheckbox} from './controls/inputs';
export {CheckboxGroup} from './controls/inputs';
export type {CheckboxProps, CheckboxGroupProps, ChoiceOption} from './controls/inputs';

export const Checkbox = withRefraction<typeof StandardCheckbox, boolean[], Labels<3>>(StandardCheckbox, {
  width:236.0, height:39.1, mount:mountCheckbox,
  markup:`<section class="collection"><div class="sample" data-type="Checkbox"><h2 class="rf-heading" id="checkTitle">复选框</h2><div class="row choices" role="group" aria-labelledby="checkTitle" id="checks"></div></div></section><span class="sr" role="status"></span>`,
});
