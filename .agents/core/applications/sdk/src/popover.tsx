import {withRefraction} from './refraction/control';
import {attachPopover as mountPopover} from './refraction/drivers.js';
import {Popover as StandardPopover} from './overlays/popover-controls';
export type {PopoverProps, FloatingPlacement} from './overlays/popover-controls';

export const Popover = withRefraction<typeof StandardPopover, number>(StandardPopover, {
  width:86, height:32.0, mount:mountPopover,
  markup:`<section id="work"><div id="actions"><div class="sample" data-type="Popover"><h2 class="rf-heading">气泡卡片</h2><button id="openPopover" class="glass">共享</button></div></div></section><div id="share" role="dialog" aria-label="共享范围" hidden="" class="floating"><strong>共享范围</strong><button>仅自己</button><button>项目成员</button><button>团队成员</button><button>所有人</button></div><span class="sr" role="status"></span>`,
});
