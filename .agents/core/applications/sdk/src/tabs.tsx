import {withRefraction, type Labels} from './refraction/control';
import {attachTabs as mountTabs} from './refraction/drivers.js';
import {Tabs as StandardTabs} from './navigation/navigation-controls';
export type {TabItem, TabsProps} from './navigation/navigation-controls';

export const Tabs = withRefraction<typeof StandardTabs, number, Labels<3>>(StandardTabs, {
  width:236.0, height:39.1, mount:mountTabs,
  markup:`<section class="collection"><div class="sample" data-type="Tabs"><h2 class="rf-heading" id="tabTitle">标签页</h2><div data-zoom="" class="row"><div id="tabs" role="tablist" aria-labelledby="tabTitle"><i aria-hidden="true"></i></div></div></div></section><span class="sr" role="status"></span>`,
});
