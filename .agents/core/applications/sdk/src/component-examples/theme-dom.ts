import '@ksf/sdk/theme.css';
import type { ApplicationSDK } from '@ksf/sdk/application-sdk';
import {
  bindTheme,
  themeVars,
  themeColorProperties,
  themeColorDefinitions,
  type ThemeColorName,
  type ColorTheme,
} from '@ksf/sdk/theme';

export function mountThemeExample(
  container: HTMLElement,
  sdk: ApplicationSDK,
  options: { theme?: ColorTheme } = {},
) {
  const disposeTheme = bindTheme(container, sdk, options);
  const role: ThemeColorName = 'foreground';
  const sample = document.createElement('div');
  sample.style.cssText = 'display:grid;gap:8px;padding:16px;width:100%';
  sample.style.background = themeVars.surface;
  sample.style.color = themeVars[role];
  for (const key of ['foreground', 'primary', 'success', 'danger'] as const) {
    const line = document.createElement('div');
    line.style.color = themeVars[key];
    line.textContent = themeColorDefinitions[key].label + ' · ' + themeColorProperties[key];
    sample.append(line);
  }
  container.append(sample);
  return {
    dispose() {
      sample.remove();
      disposeTheme();
    },
  };
}
