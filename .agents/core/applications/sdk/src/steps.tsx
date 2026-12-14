import {withRefraction, type Labels} from './refraction/control';
import {attachSteps as mountSteps} from './refraction/drivers.js';
import {Steps as StandardSteps} from './navigation/navigation-controls';
export type {StepItem, StepsProps} from './navigation/navigation-controls';

export const Steps = withRefraction<typeof StandardSteps, number, Labels<3>>(StandardSteps, {
  width:236, height:39.0, mount:mountSteps,
  markup:`<section id="adjust"><div class="sample" data-type="Steps"><h2 class="rf-heading" id="stepsTitle">步骤条</h2><div data-zoom="" class="row"><div id="phases" role="group" aria-labelledby="stepsTitle"><i></i></div></div></div></section><span class="sr" role="status"></span>`,
});
