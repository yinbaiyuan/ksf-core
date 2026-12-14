import type {CSSProperties} from 'react';
import {themeMetrics, themeColors, type ColorTheme} from '@ksf/sdk/theme';

// Keep the desktop whites neutral against the warm summit light. This palette
// is local to the light workbench. The SDK still owns the graphite surfaces.
const porcelain = {
  '--desk-paper':'#ffffff',
  '--desk-stock':'#eff3f9',
  '--desk-page':'linear-gradient(161deg,var(--desk-paper) 14%,#f6f9fd)',
  '--desk-deck':'linear-gradient(166deg,var(--desk-paper),#f1f5fb 70%,#e6ecf5)',
  '--desk-well':'linear-gradient(174deg,#dce3ee -10%,#f4f7fb 48%,var(--desk-paper) 92%)',
  '--desk-face':'radial-gradient(ellipse 70% 46% at var(--desk-light-x,27%) 0%,var(--desk-edge),transparent 92%),linear-gradient(176deg,#fff 8%,#f7f9fd 58%,#e0e7f0)',
} as const;

// The desktop and its portals use SDK surfaces without publishing an application
// theme to the running windows or overwriting the preferences of an app.
function material(theme: ColorTheme): CSSProperties {
  const ink = themeColors[theme];
  const texture = [
    'book', 'book-thread', 'book-ink', 'stock', 'page', 'deck', 'paper', 'thread',
    'glaze-high','glaze-mid','glaze-rim','recess-base','paper-shade',
    'shadow-key', 'shadow-press', 'shadow-blue', 'shadow-paper', 'shadow-well', 'shadow-float',
    'face', 'face-blue', 'well', 'contact', 'umbra', 'edge', 'ease-out', 'ease-spring',
    'motion-press', 'motion-change', 'motion-settle', 'motion-finish', 'size-sm', 'size-md', 'size-lg',
    'radius-key-sm','radius-key-md','radius-key-lg',
  ] as const;
  return Object.freeze({
    ...Object.fromEntries(texture.map(key => [
      '--desk-'+key, themeMetrics[key].replaceAll('var(--ksf-', 'var(--desk-'),
    ])),
    ...(theme==='light'?porcelain:{}),
    '--desk-ink':ink.foreground, '--desk-muted':ink.mutedForeground,
    '--desk-fine':ink.border, '--desk-accent':ink.primary,
    '--desk-active':ink.primarySurface, '--desk-warning':ink.warning,
    '--desk-error':ink.danger, '--desk-success':ink.success,
  }) as CSSProperties;
}
const light = material('light'), dark = material('dark');
export const summitMaterial = (theme:string) => theme === 'host-theme-dark' ? dark : light;
