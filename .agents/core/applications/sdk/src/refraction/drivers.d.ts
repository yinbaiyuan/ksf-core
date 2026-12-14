// Boundary between the React API and the browser drawing controllers.
export type Driver = (motion: unknown) => void | {
  read: () => unknown;
  write: (value: unknown) => void;
};
export interface Surface {
  readonly width: number;
  readonly height: number;
  readonly markup: string;
  readonly mount: Driver;
}
export function connect(
  stage: HTMLDivElement,
  surface: Surface,
  config: object,
  readProps: () => object,
): {
  dispose(): void;
  sync(): void;
  activate(active: boolean): void;
};
export const attachSlider: Driver;
export const attachSwitch: Driver;
export const attachChoices: Driver;
export const attachSegmented: Driver;
export const attachTextField: Driver;
export const attachSelect: Driver;
export const attachNumberField: Driver;
export const attachTagsInput: Driver;
export const attachTabs: Driver;
export const attachPagination: Driver;
export const attachButton: Driver;
export const attachDial: Driver;
export const attachSearchField: Driver;
export const attachColorPicker: Driver;
export const attachTimePicker: Driver;
export const attachRating: Driver;
export const attachOTPInput: Driver;
export const attachSlideToConfirm: Driver;
export const attachSteps: Driver;
export const attachProgress: Driver;
export const attachTable: Driver;
export const attachCalendar: Driver;
export const attachTreeView: Driver;
export const attachAccordion: Driver;
export const attachAIPrompt: Driver;
export const attachSheets: Driver;
export const attachPopover: Driver;
export const attachToast: Driver;
