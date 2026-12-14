import {withRefraction} from './refraction/control';
import {attachOTPInput as mountOTPInput} from './refraction/drivers.js';
import {OTPInput as StandardOTPInput} from './controls/inputs';
export type {OTPInputProps} from './controls/inputs';

export const OTPInput = withRefraction<typeof StandardOTPInput, string>(StandardOTPInput, {
  width:236, height:39.0, mount:mountOTPInput,
  markup:`<section id="adjust"><div class="sample" data-type="OTPInput"><h2 class="rf-heading"><label for="otp">验证码</label></h2><div data-zoom="" class="row"><div id="digits"><input id="otp" aria-label="六位模拟验证码" autocomplete="off" inputmode="numeric" maxlength="6" type="text" value="426"></div></div></div></section><span class="sr" role="status"></span>`,
});
