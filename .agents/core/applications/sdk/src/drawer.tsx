import {withRefraction, type ProjectRows} from './refraction/control';
import {attachSheets as mountDrawer} from './refraction/drivers.js';
import {Drawer as StandardDrawer} from './overlays/modal-controls';
export type {DrawerProps, DialogCloseReason} from './overlays/modal-controls';

export const Drawer = withRefraction<typeof StandardDrawer, string, ProjectRows>(StandardDrawer, {
  width:86, height:32.0, mount:mountDrawer,
  markup:`<section id="work"><div id="actions"><div class="sample" data-type="Drawer"><h2 class="rf-heading">抽屉</h2><button id="openDrawer" class="glass">看详情</button></div></div></section><div id="overlay" hidden=""><section class="floating" id="sheet" role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="sheetTitle"><button id="dismiss" aria-label="关闭"><i class="cross"></i></button><h3 id="sheetTitle"></h3><div id="sheetContent"></div></section></div><span class="sr" role="status"></span>`,
});
