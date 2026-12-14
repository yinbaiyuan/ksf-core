import {withRefraction, type ProjectRows} from './refraction/control';
import {attachSearchField as mountSearchField} from './refraction/drivers.js';
import {SearchField as StandardSearchField} from './controls/inputs';
export type {SearchFieldProps} from './controls/inputs';

export const SearchField = withRefraction<typeof StandardSearchField, string, ProjectRows>(StandardSearchField, {
  width:236, height:39.0, mount:mountSearchField,
  markup:`<section id="adjust"><div class="sample" data-type="SearchField"><h2 class="rf-heading"><label for="query">搜索框</label></h2><div data-zoom="" class="row"><div class="search well"><i aria-hidden="true"><span></span></i><input id="query" type="search" placeholder="查找评审资料" autocomplete="off" aria-controls="results" aria-expanded="false" role="combobox"><kbd>/</kbd><button id="emptySearch" aria-label="清除搜索" hidden=""><i class="cross"></i></button><div id="results" class="floating" hidden="" role="listbox"></div></div></div></div></section><span class="sr" role="status"></span>`,
});
