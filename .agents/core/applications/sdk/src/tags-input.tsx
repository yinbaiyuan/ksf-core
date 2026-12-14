import {withRefraction} from './refraction/control';
import {attachTagsInput as mountTagsInput} from './refraction/drivers.js';
import {TagsInput as StandardTagsInput} from './controls/extended-inputs';
export type {TagsInputProps} from './controls/extended-inputs';

export const TagsInput = withRefraction<typeof StandardTagsInput, string[]>(StandardTagsInput, {
  width:236.0, height:39.1, mount:mountTagsInput,
  markup:`<section class="collection"><div class="sample" data-type="TagsInput"><h2 class="rf-heading"><label for="add">标签输入</label></h2><div data-zoom="" class="row" id="tags"><div id="chips"></div><label class="add"><span>＋</span><input id="add" placeholder="添加" autocomplete="off" maxlength="4"></label></div></div></section><span class="sr" role="status"></span>`,
});
