import {withRefraction, type ProjectRows} from './refraction/control';
import {attachTable as mountTable} from './refraction/drivers.js';
import {Table as StandardTable} from './content/table-control';
export type {TableProps, TableColumn, TableSort, TableFilterOption, TablePagination} from './content/table-control';

export const Table = withRefraction<typeof StandardTable, number, ProjectRows>(StandardTable, {
  width:374, height:108.0, mount:mountTable,
  markup:`<section id="work"><div class="sample" data-type="Table"><div class="paper"><table aria-label="评审资料"><thead><tr><th><button id="sortTitle">项目</button></th><th><button id="sortDate">日期</button></th><th><button id="stateFilter">状态</button></th></tr></thead><tbody id="records"></tbody></table></div></div></section><span class="sr" role="status"></span>`,
});
