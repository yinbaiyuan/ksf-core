import {withRefraction} from './refraction/control';
import {attachRating as mountRating} from './refraction/drivers.js';
import {Rating as StandardRating} from './controls/inputs';
export type {RatingProps} from './controls/inputs';

export const Rating = withRefraction<typeof StandardRating, number>(StandardRating, {
  width:236, height:39.0, mount:mountRating,
  markup:`<section id="adjust"><div class="sample" data-type="Rating"><h2 class="rf-heading" id="ratingTitle">评分</h2><div data-zoom="" class="row"><div id="rating" role="radiogroup" aria-labelledby="ratingTitle"></div><span id="ratingText"></span></div></div></section><span class="sr" role="status"></span>`,
});
