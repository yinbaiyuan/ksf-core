import type {ApplicationSDK} from './application-sdk.ts';

export type ColorTheme = 'light' | 'dark';
export type ThemeMode = ColorTheme | 'system';

/** Semantic roles shared by SDK components, applications and the component catalog. */
export const themeColorDefinitions = Object.freeze({
  background: {label: '内容背景', group: '背景', usage: '应用主要内容区域'},
  surface: {label: '分区背景', group: '背景', usage: '与主背景区分的内容分区'},
  surfaceRaised: {label: '浮层背景', group: '背景', usage: '菜单、弹层或抬高的内容表面'},
  foreground: {label: '正文文字', group: '文字', usage: '标题和主要正文'},
  mutedForeground: {label: '辅助文字', group: '文字', usage: '说明、次要信息；仍需清晰可读'},
  border: {label: '轻边界', group: '边界', usage: '装饰分隔；不单独承担交互控件识别'},
  borderStrong: {label: '交互边界', group: '边界', usage: '需要明确识别的控件轮廓'},
  primary: {label: '主操作色', group: '主色', usage: '主要操作、链接或强调文字'},
  onPrimary: {label: '主色上文字', group: '主色', usage: '仅用于实色主操作背景上的文字'},
  primarySurface: {label: '主色浅底', group: '主色', usage: '轻量强调背景，搭配主操作色文字'},
  focusRing: {label: '焦点轮廓', group: '主色', usage: '键盘焦点的可见轮廓'},
  selection: {label: '选区背景', group: '主色', usage: '选中的文字或项目背景'},
  selectionForeground: {label: '选区文字', group: '主色', usage: '搭配选区背景使用'},
  success: {label: '成功文字', group: '语义', usage: '成功信息的文字或图标'},
  successSurface: {label: '成功背景', group: '语义', usage: '搭配成功文字的浅底'},
  warning: {label: '警告文字', group: '语义', usage: '需要注意的信息文字或图标'},
  warningSurface: {label: '警告背景', group: '语义', usage: '搭配警告文字的浅底'},
  danger: {label: '危险文字', group: '语义', usage: '错误或危险操作的文字与图标'},
  dangerSurface: {label: '危险背景', group: '语义', usage: '搭配危险文字的浅底'},
  info: {label: '提示文字', group: '语义', usage: '普通提示信息的文字或图标'},
  infoSurface: {label: '提示背景', group: '语义', usage: '搭配提示文字的浅底'},
  scrim: {label: '遮罩', group: '背景', usage: '内容遮罩，不用作正文背景'},
} as const);

export type ThemeColorName = keyof typeof themeColorDefinitions;
export type ThemeColors = Readonly<Record<ThemeColorName, string>>;
export const themeColorNames = Object.freeze(Object.keys(themeColorDefinitions) as ThemeColorName[]);

/** Shared geometry and timing. The generator writes scoped CSS and the reference table. */
export const themeMetrics = Object.freeze({
  'font-ui': 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif',
  'type-body':'14px', 'leading-body':'22px',
  'type-small':'12px', 'leading-small':'18px',
  'type-h1':'22px', 'leading-h1':'30px',
  'type-h2':'19px', 'leading-h2':'28px',
  'type-h3':'16px', 'leading-h3':'24px',
  'type-h4':'15px', 'leading-h4':'22px',
  'type-h5':'14px', 'leading-h5':'22px',
  'type-h6':'13px', 'leading-h6':'20px',
  'size-sm': '24px', 'size-md': '32px', 'size-lg': '40px', 'size-icon':'16px',
  'slot-inset':'2px', 'slot-gap':'4px', 'bar-stacked':'80px','object-lane':'64px',
  'book':'linear-gradient(90deg,#0218413b,transparent 8px,#ffffff08 14px,#15225b09 calc(100% - 20px),#08236629),linear-gradient(151deg,light-dark(#355fbb,#274983),light-dark(#1946a0,#153365) 39%,light-dark(#153775,#102343))',
  'book-thread':'repeating-linear-gradient(90deg,#ffffff0b 0 1px,transparent 1px 3px),repeating-linear-gradient(0deg,#00133c12 0 1px,transparent 1px 3px)',
  // Keep the daylight endpoints independent of color-scheme for continuous day/night motion.
  'glaze-high':'#ffffff', 'glaze-mid':'#f6f8fb', 'glaze-rim':'#e1e6ed',
  'recess-base':'#dce2ea', 'paper-shade':'#f4f7fb',
  'book-tab':'linear-gradient(168deg,var(--ksf-glaze-high),#f8fafe 66%,#e8edf4)',
  'stock':'light-dark(var(--ksf-paper-shade),#1c222e)',
  'thread':'linear-gradient(162deg,#fb9e52,#fc591a 37%,#d7360d 86%,#a52912)',
  'page':'linear-gradient(161deg,var(--ksf-paper),light-dark(#f9fbfd,#1d242f))',
  'deck':'linear-gradient(166deg,var(--ksf-paper),light-dark(#f2f5f9,#202632) 70%,light-dark(#e9edf3,#1a212d))',
  'shadow-paper':'inset .3px 1px var(--ksf-edge),0 0 0 .7px var(--ksf-contact),0 1px 0 var(--ksf-paper),0 2px .5px var(--ksf-contact),0 4px 5px -4px var(--ksf-umbra)',
  'shadow-press':'inset 0 1px 2px var(--ksf-contact),0 .45px 1px var(--ksf-umbra)',
  'paper':'light-dark(var(--ksf-glaze-high),#202630)', 'book-ink':'#ffffff',
  'color-flag':'light-dark(#af3813,#ff9e70)',
  'radius-key-sm':'5px','radius-key-md':'7px','radius-key-lg':'9px',
  'space-1':'4px', 'space-2':'8px', 'space-3':'12px', 'space-4':'16px', 'space-6':'24px',
  'radius-check':'3.5px', 'radius-inset':'4px', 'radius-control':'7px', 'radius-panel':'8px', 'radius-modal':'12px',
  'motion-press':'80ms', 'motion-change':'160ms', 'motion-settle':'240ms', 'motion-finish':'320ms',
  'ease-out':'cubic-bezier(.2,.74,.24,1)', 'ease-spring':'cubic-bezier(.2,1.35,.34,1)',
  'contact':'light-dark(#24365424,#02050a6e)', 'umbra':'light-dark(#182d4b42,#030715ab)',
  'well':'linear-gradient(174deg,light-dark(var(--ksf-recess-base),#10161f) -10%,light-dark(var(--ksf-glaze-mid),#1a202c) 48%,light-dark(var(--ksf-glaze-high),#222935) 92%)',
  'face':'radial-gradient(ellipse 70% 46% at var(--ksf-light-x,27%) 0%,var(--ksf-edge),transparent 92%),linear-gradient(176deg,light-dark(var(--ksf-glaze-high),#494f5a) 8%,light-dark(var(--ksf-glaze-mid),#303745) 58%,light-dark(var(--ksf-glaze-rim),#282e3b) 100%)',
  'edge':'light-dark(#fffffffc,#eeeef128)',
  'face-blue':'radial-gradient(ellipse 84% 62% at var(--ksf-spot-x,27%) var(--ksf-spot-y,-12%),#e6f3ff4a,transparent 84%),linear-gradient(174deg,#548bff -5%,#316ef0 27%,#2059d0 62%,#14409e 95%,#1f52b3)',
  'face-ink':'linear-gradient(161deg,#425a86,#263656 33%,#111c38 66%,#162343 92%,#233760)',
  'shadow-blue':'inset .5px 1px 1px #ffffff78,inset 0 -1px 1px #041e7266,inset 0 0 0 .7px #0e35883b,0 1px 1px #0d27654a,0 3px 4px -2.1px var(--ksf-umbra)',
  'shadow-key':'inset .4px 1px .85px var(--ksf-edge),inset 0 -1.15px 1px #10213d17,0 0 0 .65px var(--ksf-contact),0 1.25px .8px var(--ksf-contact),0 3.2px 3.2px -2.25px var(--ksf-umbra)',
  'shadow-well':'inset .2px 1.4px 2.7px -1.35px var(--ksf-umbra),inset 0 2.5px 4.8px -2px var(--ksf-contact),inset 0 0 0 .8px light-dark(#35465738,#c4d4f637),0 1px var(--ksf-edge)',
  'shadow-float':'inset 0 1px var(--ksf-edge),0 0 0 .6px var(--ksf-contact),0 2px 3px -1px var(--ksf-contact),0 12px 26px -11px var(--ksf-umbra)',
} as const);

/** KSF 折光. theme.css and the public color table are generated from these palettes. */
export const themeColors: Readonly<Record<ColorTheme, ThemeColors>> = Object.freeze({
  light: Object.freeze({
    background: '#ffffff', surface: '#f2f5f9', surfaceRaised: '#ffffff',
    foreground: '#172a46', mutedForeground: '#48607b', border: '#24365b24', borderStrong: '#79869f',
    primary: '#194eb9', onPrimary: '#ffffff', primarySurface: '#e6efff', focusRing: '#194eb9',
    selection: '#e6efff', selectionForeground: '#172a46',
    success: '#07684f', successSurface: '#e2f6ef', warning: '#8e4e06', warningSurface: '#fff2d9',
    danger: '#b63442', dangerSurface: '#ffeaee', info: '#194eb9', infoSurface: '#e6efff', scrim: '#101d3952',
  }),
  dark: Object.freeze({
    background: '#141923', surface: '#1b222d', surfaceRaised: '#242a35',
    foreground: '#ffffff', mutedForeground: '#b3bfd5', border: '#c2d3ff28', borderStrong: '#8794af',
    primary: '#8bbcff', onPrimary: '#09152d', primarySurface: '#1e3459', focusRing: '#8bbcff',
    selection: '#1e3459', selectionForeground: '#ffffff',
    success: '#72e0bd', successSurface: '#123a32', warning: '#ffcd82', warningSurface: '#42311e',
    danger: '#ff9ea8', dangerSurface: '#4c222e', info: '#8bbcff', infoSurface: '#1e3459', scrim: '#101d3952',
  }),
});

export const themeColorProperties = Object.freeze(Object.fromEntries(themeColorNames.map(name =>
  [name, '--ksf-color-' + name.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase())],
)) as Record<ThemeColorName, `--ksf-color-${string}`>);

/** CSS references for inline styles, following the nearest theme boundary automatically. */
export const themeVars = Object.freeze(Object.fromEntries(themeColorNames.map(name =>
  [name, `var(${themeColorProperties[name]})`],
)) as Record<ThemeColorName, `var(--ksf-color-${string})`>);

const owners = new WeakMap<HTMLElement, symbol>();
type ThemeHost = Pick<ApplicationSDK, 'getSnapshot' | 'subscribe'>;

/** Bind an application-owned DOM root. Import theme.css separately; dispose on unmount. */
export function bindTheme(element: HTMLElement, sdk: ThemeHost, options: {theme?: ColorTheme} = {}): () => void {
  const {theme} = options;
  if (theme !== undefined && theme !== 'light' && theme !== 'dark') throw Error('主题只支持 light 或 dark。');
  if (owners.has(element)) throw Error('此容器已绑定主题，请先释放上一次绑定。');
  const token = Symbol('theme'), previous = element.getAttribute('data-ksf-theme');
  let last: ThemeMode, disposed = false;
  owners.set(element, token);
  const restore = () => {
    if (element.getAttribute('data-ksf-theme') === last) {
      if (previous === null) element.removeAttribute('data-ksf-theme');
      else element.setAttribute('data-ksf-theme', previous);
    }
    owners.delete(element);
  };
  const update = () => {
    if (disposed) return;
    const mode = theme ?? sdk.getSnapshot().material.themeMode;
    last = mode === 'light' || mode === 'dark' ? mode : 'system';
    if (element.getAttribute('data-ksf-theme') !== last) element.setAttribute('data-ksf-theme', last);
  };
  let unsubscribe: () => void;
  try { update(); unsubscribe = theme ? () => {} : sdk.subscribe(update); }
  catch (error) { restore(); throw error; }
  return () => {
    if (disposed || owners.get(element) !== token) return;
    disposed = true;
    try { unsubscribe(); } finally { restore(); }
  };
}
