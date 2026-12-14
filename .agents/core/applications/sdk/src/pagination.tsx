import {withRefraction} from './refraction/control';
import {attachPagination as mountPagination} from './refraction/drivers.js';
import {Pagination as StandardPagination} from './navigation/navigation-controls';
export type {PaginationProps} from './navigation/navigation-controls';

export const Pagination = withRefraction<typeof StandardPagination, number>(StandardPagination, {
  width:236.0, height:39.1, mount:mountPagination,
  markup:`<section class="collection"><div class="sample" data-type="Pagination"><h2 class="rf-heading">分页</h2><div data-zoom="" class="row"><div id="pages" aria-label="分页" role="navigation"><button id="back" aria-label="上一页"><i class="chev"></i></button><div class="pagesInner"><i class="pill key"></i></div><button id="forward" aria-label="下一页"><i class="chev"></i></button></div></div></div></section><span class="sr" role="status"></span>`,
});
