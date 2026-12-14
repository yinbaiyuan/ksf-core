import {restoreCardNavigation} from './desktop-card-model.mjs';
import {restoreObjectNavigation} from './object-view-model.mjs';
import {restoreInboxNavigation} from './inbox-view.mjs';
import {restoreForecastNavigation} from './forecast-day-model.mjs';
import {restoreFutureNavigation} from './future-model.mjs';
/** Run all navigation compatibility at the one durable-session loading boundary. */
export const restoreNavigation=value=>restoreCardNavigation(restoreObjectNavigation(restoreInboxNavigation(restoreFutureNavigation(restoreForecastNavigation(value)))));
