import {withRefraction, type Labels} from './refraction/control';
import {attachChoices as mountRadioGroup} from './refraction/drivers.js';
import {RadioGroup as StandardRadioGroup} from './controls/inputs';
export type {RadioGroupProps, ChoiceOption} from './controls/inputs';

export const RadioGroup = withRefraction<typeof StandardRadioGroup, number, Labels<3>>(StandardRadioGroup, {
  width:236.0, height:39.1, mount:mountRadioGroup,
  markup:`<section class="collection"><div class="sample" data-type="RadioGroup"><h2 class="rf-heading" id="radioTitle">单选组</h2><div class="row choices" role="radiogroup" aria-labelledby="radioTitle" id="radios"></div></div></section><span class="sr" role="status"></span>`,
});
