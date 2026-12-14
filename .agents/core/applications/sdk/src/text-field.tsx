import {withRefraction} from './refraction/control';
import {attachTextField as mountTextField} from './refraction/drivers.js';
import {TextField as StandardTextField} from './controls/inputs';
export type {TextFieldProps, ControlSize} from './controls/inputs';

export const TextField = withRefraction<typeof StandardTextField, string>(StandardTextField, {
  width:236.0, height:39.1, mount:mountTextField,
  markup:`<section class="collection"><div class="sample" data-type="TextField"><h2 class="rf-heading"><label for="name">输入框</label></h2><div data-zoom="" class="row"><div class="field well" id="fieldName"><input id="name" value="产品设计评审" maxlength="30" autocomplete="off" placeholder="输入项目名称"><button id="clear" aria-label="清空名称"><i class="cross"></i></button></div></div></div></section><span class="sr" role="status"></span>`,
});
