import {withRefraction, type ProjectRows} from './refraction/control';
import {attachCalendar as mountCalendar} from './refraction/drivers.js';
import {Calendar as StandardCalendar} from './date/date-controls';
export type {CalendarProps} from './date/date-controls';

export const Calendar = withRefraction<typeof StandardCalendar, string, ProjectRows>(StandardCalendar, {
  width:191, height:140.0, mount:mountCalendar,
  markup:`<section id="work"><div class="sample" data-type="Calendar"><h2 class="rf-heading">日历</h2><div id="month" class="paper"><div class="monthHeader"><button id="goMonth">2026 年 12 月</button><button id="prevMonth" aria-label="上个月">‹</button><button id="nextMonth" aria-label="下个月">›</button></div><div id="days"></div></div></div></section><span class="sr" role="status"></span>`,
});
