import {withRefraction, type ProjectRows} from './refraction/control';
import {attachSheets as mountDialog} from './refraction/drivers.js';
import {Dialog as StandardDialog} from './overlays/modal-controls';
export type {DialogProps, DialogCloseReason} from './overlays/modal-controls';

export const Dialog = withRefraction<typeof StandardDialog, string, ProjectRows>(StandardDialog, {
  width:86, height:32.0, mount:mountDialog,
  markup:`<section id="work"><div id="actions"><div class="sample" data-type="Dialog"><h2 class="rf-heading">对话框</h2><button id="openDialog" class="glass">重命名</button></div></div></section><div id="overlay" hidden=""><section class="floating" id="sheet" role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="sheetTitle"><button id="dismiss" aria-label="关闭"><i class="cross"></i></button><h3 id="sheetTitle"></h3><div id="sheetContent"></div></section></div><span class="sr" role="status"></span>`,
});
