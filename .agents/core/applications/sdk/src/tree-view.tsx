import {withRefraction, type ProjectRows} from './refraction/control';
import {attachTreeView as mountTreeView} from './refraction/drivers.js';
import {TreeView as StandardTreeView} from './content/tree';
export type {TreeViewProps, TreeNode} from './content/tree';

export const TreeView = withRefraction<typeof StandardTreeView, number, ProjectRows>(StandardTreeView, {
  width:159, height:63.0, mount:mountTreeView,
  markup:`<section id="work"><div class="sample" data-type="TreeView"><h2 class="rf-heading">树形目录</h2><div id="tree" role="tree" aria-label="资料目录"></div></div></section><span class="sr" role="status"></span>`,
});
