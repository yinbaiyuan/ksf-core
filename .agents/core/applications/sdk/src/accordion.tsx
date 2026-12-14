import {withRefraction, type ProjectRows} from './refraction/control';
import {attachAccordion as mountAccordion} from './refraction/drivers.js';
import {Accordion as StandardAccordion} from './content/display-controls';
export type {AccordionItem, AccordionProps} from './content/display-controls';

export const Accordion = withRefraction<typeof StandardAccordion, boolean[], ProjectRows>(StandardAccordion, {
  width:159, height:33.0, mount:mountAccordion,
  markup:`<section id="work"><div class="sample" data-type="Accordion"><h2 class="rf-heading">折叠面板</h2><div id="accordion"><button id="fold" aria-expanded="false" aria-controls="foldDetail">评审清单<span id="checksDone"></span><i></i></button><div id="foldDetail" inert=""><div><label><input type="checkbox" checked=""><span>核对原型</span></label><label><input type="checkbox"><span>同步结论</span></label></div></div></div></div></section><span class="sr" role="status"></span>`,
});
