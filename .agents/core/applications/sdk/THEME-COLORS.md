# 浅深主题公共配色

由 `src/theme.ts` 生成，修改配色后执行 `npm run theme:generate`；`npm run theme:check` 核对一致性。仅两套颜色主题，system 表示跟随系统，并非第三套配色。

SDK 新组件与应用共用 `--ksf-color-*`；React 内联样式可用 `themeVars`，需要原始值时读取 `themeColors.light`／`dark`。完整接入说明见 [SDK README](README.md#公共主题颜色)。

| 用途 | CSS 变量 | 浅色 | 深色 | 使用说明 |
| --- | --- | --- | --- | --- |
  --ksf-font-ui: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
  --ksf-type-body: 14px;
  --ksf-leading-body: 22px;
  --ksf-type-small: 12px;
  --ksf-leading-small: 18px;
  --ksf-type-h1: 22px;
  --ksf-leading-h1: 30px;
  --ksf-type-h2: 19px;
  --ksf-leading-h2: 28px;
  --ksf-type-h3: 16px;
  --ksf-leading-h3: 24px;
  --ksf-type-h4: 15px;
  --ksf-leading-h4: 22px;
  --ksf-type-h5: 14px;
  --ksf-leading-h5: 22px;
  --ksf-type-h6: 13px;
  --ksf-leading-h6: 20px;
  --ksf-size-sm: 24px;
  --ksf-size-md: 32px;
  --ksf-size-lg: 40px;
  --ksf-size-icon: 16px;
  --ksf-slot-inset: 2px;
  --ksf-slot-gap: 4px;
  --ksf-bar-stacked: 80px;
  --ksf-object-lane: 64px;
  --ksf-book: linear-gradient(90deg,#0218413b,transparent 8px,#ffffff08 14px,#15225b09 calc(100% - 20px),#08236629),linear-gradient(151deg,light-dark(#355fbb,#274983),light-dark(#1946a0,#153365) 39%,light-dark(#153775,#102343));
  --ksf-book-thread: repeating-linear-gradient(90deg,#ffffff0b 0 1px,transparent 1px 3px),repeating-linear-gradient(0deg,#00133c12 0 1px,transparent 1px 3px);
  --ksf-glaze-high: #ffffff;
  --ksf-glaze-mid: #f6f8fb;
  --ksf-glaze-rim: #e1e6ed;
  --ksf-recess-base: #dce2ea;
  --ksf-paper-shade: #f4f7fb;
  --ksf-book-tab: linear-gradient(168deg,var(--ksf-glaze-high),#f8fafe 66%,#e8edf4);
  --ksf-stock: light-dark(var(--ksf-paper-shade),#1c222e);
  --ksf-thread: linear-gradient(162deg,#fb9e52,#fc591a 37%,#d7360d 86%,#a52912);
  --ksf-page: linear-gradient(161deg,var(--ksf-paper),light-dark(#f9fbfd,#1d242f));
  --ksf-deck: linear-gradient(166deg,var(--ksf-paper),light-dark(#f2f5f9,#202632) 70%,light-dark(#e9edf3,#1a212d));
  --ksf-shadow-paper: inset .3px 1px var(--ksf-edge),0 0 0 .7px var(--ksf-contact),0 1px 0 var(--ksf-paper),0 2px .5px var(--ksf-contact),0 4px 5px -4px var(--ksf-umbra);
  --ksf-shadow-press: inset 0 1px 2px var(--ksf-contact),0 .45px 1px var(--ksf-umbra);
  --ksf-paper: light-dark(var(--ksf-glaze-high),#202630);
  --ksf-book-ink: #ffffff;
  --ksf-color-flag: light-dark(#af3813,#ff9e70);
  --ksf-radius-key-sm: 5px;
  --ksf-radius-key-md: 7px;
  --ksf-radius-key-lg: 9px;
  --ksf-space-1: 4px;
  --ksf-space-2: 8px;
  --ksf-space-3: 12px;
  --ksf-space-4: 16px;
  --ksf-space-6: 24px;
  --ksf-radius-check: 3.5px;
  --ksf-radius-inset: 4px;
  --ksf-radius-control: 7px;
  --ksf-radius-panel: 8px;
  --ksf-radius-modal: 12px;
  --ksf-motion-press: 80ms;
  --ksf-motion-change: 160ms;
  --ksf-motion-settle: 240ms;
  --ksf-motion-finish: 320ms;
  --ksf-ease-out: cubic-bezier(.2,.74,.24,1);
  --ksf-ease-spring: cubic-bezier(.2,1.35,.34,1);
  --ksf-contact: light-dark(#24365424,#02050a6e);
  --ksf-umbra: light-dark(#182d4b42,#030715ab);
  --ksf-well: linear-gradient(174deg,light-dark(var(--ksf-recess-base),#10161f) -10%,light-dark(var(--ksf-glaze-mid),#1a202c) 48%,light-dark(var(--ksf-glaze-high),#222935) 92%);
  --ksf-face: radial-gradient(ellipse 70% 46% at var(--ksf-light-x,27%) 0%,var(--ksf-edge),transparent 92%),linear-gradient(176deg,light-dark(var(--ksf-glaze-high),#494f5a) 8%,light-dark(var(--ksf-glaze-mid),#303745) 58%,light-dark(var(--ksf-glaze-rim),#282e3b) 100%);
  --ksf-edge: light-dark(#fffffffc,#eeeef128);
  --ksf-face-blue: radial-gradient(ellipse 84% 62% at var(--ksf-spot-x,27%) var(--ksf-spot-y,-12%),#e6f3ff4a,transparent 84%),linear-gradient(174deg,#548bff -5%,#316ef0 27%,#2059d0 62%,#14409e 95%,#1f52b3);
  --ksf-face-ink: linear-gradient(161deg,#425a86,#263656 33%,#111c38 66%,#162343 92%,#233760);
  --ksf-shadow-blue: inset .5px 1px 1px #ffffff78,inset 0 -1px 1px #041e7266,inset 0 0 0 .7px #0e35883b,0 1px 1px #0d27654a,0 3px 4px -2.1px var(--ksf-umbra);
  --ksf-shadow-key: inset .4px 1px .85px var(--ksf-edge),inset 0 -1.15px 1px #10213d17,0 0 0 .65px var(--ksf-contact),0 1.25px .8px var(--ksf-contact),0 3.2px 3.2px -2.25px var(--ksf-umbra);
  --ksf-shadow-well: inset .2px 1.4px 2.7px -1.35px var(--ksf-umbra),inset 0 2.5px 4.8px -2px var(--ksf-contact),inset 0 0 0 .8px light-dark(#35465738,#c4d4f637),0 1px var(--ksf-edge);
  --ksf-shadow-float: inset 0 1px var(--ksf-edge),0 0 0 .6px var(--ksf-contact),0 2px 3px -1px var(--ksf-contact),0 12px 26px -11px var(--ksf-umbra);
| 内容背景 | `--ksf-color-background` | `#ffffff` | `#141923` | 应用主要内容区域 |
| 分区背景 | `--ksf-color-surface` | `#f2f5f9` | `#1b222d` | 与主背景区分的内容分区 |
| 浮层背景 | `--ksf-color-surface-raised` | `#ffffff` | `#242a35` | 菜单、弹层或抬高的内容表面 |
| 正文文字 | `--ksf-color-foreground` | `#172a46` | `#ffffff` | 标题和主要正文 |
| 辅助文字 | `--ksf-color-muted-foreground` | `#48607b` | `#b3bfd5` | 说明、次要信息；仍需清晰可读 |
| 轻边界 | `--ksf-color-border` | `#24365b24` | `#c2d3ff28` | 装饰分隔；不单独承担交互控件识别 |
| 交互边界 | `--ksf-color-border-strong` | `#79869f` | `#8794af` | 需要明确识别的控件轮廓 |
| 主操作色 | `--ksf-color-primary` | `#194eb9` | `#8bbcff` | 主要操作、链接或强调文字 |
| 主色上文字 | `--ksf-color-on-primary` | `#ffffff` | `#09152d` | 仅用于实色主操作背景上的文字 |
| 主色浅底 | `--ksf-color-primary-surface` | `#e6efff` | `#1e3459` | 轻量强调背景，搭配主操作色文字 |
| 焦点轮廓 | `--ksf-color-focus-ring` | `#194eb9` | `#8bbcff` | 键盘焦点的可见轮廓 |
| 选区背景 | `--ksf-color-selection` | `#e6efff` | `#1e3459` | 选中的文字或项目背景 |
| 选区文字 | `--ksf-color-selection-foreground` | `#172a46` | `#ffffff` | 搭配选区背景使用 |
| 成功文字 | `--ksf-color-success` | `#07684f` | `#72e0bd` | 成功信息的文字或图标 |
| 成功背景 | `--ksf-color-success-surface` | `#e2f6ef` | `#123a32` | 搭配成功文字的浅底 |
| 警告文字 | `--ksf-color-warning` | `#8e4e06` | `#ffcd82` | 需要注意的信息文字或图标 |
| 警告背景 | `--ksf-color-warning-surface` | `#fff2d9` | `#42311e` | 搭配警告文字的浅底 |
| 危险文字 | `--ksf-color-danger` | `#b63442` | `#ff9ea8` | 错误或危险操作的文字与图标 |
| 危险背景 | `--ksf-color-danger-surface` | `#ffeaee` | `#4c222e` | 搭配危险文字的浅底 |
| 提示文字 | `--ksf-color-info` | `#194eb9` | `#8bbcff` | 普通提示信息的文字或图标 |
| 提示背景 | `--ksf-color-info-surface` | `#e6efff` | `#1e3459` | 搭配提示文字的浅底 |
| 遮罩 | `--ksf-color-scrim` | `#101d3952` | `#101d3952` | 内容遮罩，不用作正文背景 |

## 尺寸、表面与动效

详见 [折光规范](DESIGN.md)。

| 变量 | 默认值 |
| --- | --- |
| `--ksf-font-ui` | `system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif` |
| `--ksf-type-body` | `14px` |
| `--ksf-leading-body` | `22px` |
| `--ksf-type-small` | `12px` |
| `--ksf-leading-small` | `18px` |
| `--ksf-type-h1` | `22px` |
| `--ksf-leading-h1` | `30px` |
| `--ksf-type-h2` | `19px` |
| `--ksf-leading-h2` | `28px` |
| `--ksf-type-h3` | `16px` |
| `--ksf-leading-h3` | `24px` |
| `--ksf-type-h4` | `15px` |
| `--ksf-leading-h4` | `22px` |
| `--ksf-type-h5` | `14px` |
| `--ksf-leading-h5` | `22px` |
| `--ksf-type-h6` | `13px` |
| `--ksf-leading-h6` | `20px` |
| `--ksf-size-sm` | `24px` |
| `--ksf-size-md` | `32px` |
| `--ksf-size-lg` | `40px` |
| `--ksf-size-icon` | `16px` |
| `--ksf-slot-inset` | `2px` |
| `--ksf-slot-gap` | `4px` |
| `--ksf-bar-stacked` | `80px` |
| `--ksf-object-lane` | `64px` |
| `--ksf-book` | `linear-gradient(90deg,#0218413b,transparent 8px,#ffffff08 14px,#15225b09 calc(100% - 20px),#08236629),linear-gradient(151deg,light-dark(#355fbb,#274983),light-dark(#1946a0,#153365) 39%,light-dark(#153775,#102343))` |
| `--ksf-book-thread` | `repeating-linear-gradient(90deg,#ffffff0b 0 1px,transparent 1px 3px),repeating-linear-gradient(0deg,#00133c12 0 1px,transparent 1px 3px)` |
| `--ksf-glaze-high` | `#ffffff` |
| `--ksf-glaze-mid` | `#f6f8fb` |
| `--ksf-glaze-rim` | `#e1e6ed` |
| `--ksf-recess-base` | `#dce2ea` |
| `--ksf-paper-shade` | `#f4f7fb` |
| `--ksf-book-tab` | `linear-gradient(168deg,var(--ksf-glaze-high),#f8fafe 66%,#e8edf4)` |
| `--ksf-stock` | `light-dark(var(--ksf-paper-shade),#1c222e)` |
| `--ksf-thread` | `linear-gradient(162deg,#fb9e52,#fc591a 37%,#d7360d 86%,#a52912)` |
| `--ksf-page` | `linear-gradient(161deg,var(--ksf-paper),light-dark(#f9fbfd,#1d242f))` |
| `--ksf-deck` | `linear-gradient(166deg,var(--ksf-paper),light-dark(#f2f5f9,#202632) 70%,light-dark(#e9edf3,#1a212d))` |
| `--ksf-shadow-paper` | `inset .3px 1px var(--ksf-edge),0 0 0 .7px var(--ksf-contact),0 1px 0 var(--ksf-paper),0 2px .5px var(--ksf-contact),0 4px 5px -4px var(--ksf-umbra)` |
| `--ksf-shadow-press` | `inset 0 1px 2px var(--ksf-contact),0 .45px 1px var(--ksf-umbra)` |
| `--ksf-paper` | `light-dark(var(--ksf-glaze-high),#202630)` |
| `--ksf-book-ink` | `#ffffff` |
| `--ksf-color-flag` | `light-dark(#af3813,#ff9e70)` |
| `--ksf-radius-key-sm` | `5px` |
| `--ksf-radius-key-md` | `7px` |
| `--ksf-radius-key-lg` | `9px` |
| `--ksf-space-1` | `4px` |
| `--ksf-space-2` | `8px` |
| `--ksf-space-3` | `12px` |
| `--ksf-space-4` | `16px` |
| `--ksf-space-6` | `24px` |
| `--ksf-radius-check` | `3.5px` |
| `--ksf-radius-inset` | `4px` |
| `--ksf-radius-control` | `7px` |
| `--ksf-radius-panel` | `8px` |
| `--ksf-radius-modal` | `12px` |
| `--ksf-motion-press` | `80ms` |
| `--ksf-motion-change` | `160ms` |
| `--ksf-motion-settle` | `240ms` |
| `--ksf-motion-finish` | `320ms` |
| `--ksf-ease-out` | `cubic-bezier(.2,.74,.24,1)` |
| `--ksf-ease-spring` | `cubic-bezier(.2,1.35,.34,1)` |
| `--ksf-contact` | `light-dark(#24365424,#02050a6e)` |
| `--ksf-umbra` | `light-dark(#182d4b42,#030715ab)` |
| `--ksf-well` | `linear-gradient(174deg,light-dark(var(--ksf-recess-base),#10161f) -10%,light-dark(var(--ksf-glaze-mid),#1a202c) 48%,light-dark(var(--ksf-glaze-high),#222935) 92%)` |
| `--ksf-face` | `radial-gradient(ellipse 70% 46% at var(--ksf-light-x,27%) 0%,var(--ksf-edge),transparent 92%),linear-gradient(176deg,light-dark(var(--ksf-glaze-high),#494f5a) 8%,light-dark(var(--ksf-glaze-mid),#303745) 58%,light-dark(var(--ksf-glaze-rim),#282e3b) 100%)` |
| `--ksf-edge` | `light-dark(#fffffffc,#eeeef128)` |
| `--ksf-face-blue` | `radial-gradient(ellipse 84% 62% at var(--ksf-spot-x,27%) var(--ksf-spot-y,-12%),#e6f3ff4a,transparent 84%),linear-gradient(174deg,#548bff -5%,#316ef0 27%,#2059d0 62%,#14409e 95%,#1f52b3)` |
| `--ksf-face-ink` | `linear-gradient(161deg,#425a86,#263656 33%,#111c38 66%,#162343 92%,#233760)` |
| `--ksf-shadow-blue` | `inset .5px 1px 1px #ffffff78,inset 0 -1px 1px #041e7266,inset 0 0 0 .7px #0e35883b,0 1px 1px #0d27654a,0 3px 4px -2.1px var(--ksf-umbra)` |
| `--ksf-shadow-key` | `inset .4px 1px .85px var(--ksf-edge),inset 0 -1.15px 1px #10213d17,0 0 0 .65px var(--ksf-contact),0 1.25px .8px var(--ksf-contact),0 3.2px 3.2px -2.25px var(--ksf-umbra)` |
| `--ksf-shadow-well` | `inset .2px 1.4px 2.7px -1.35px var(--ksf-umbra),inset 0 2.5px 4.8px -2px var(--ksf-contact),inset 0 0 0 .8px light-dark(#35465738,#c4d4f637),0 1px var(--ksf-edge)` |
| `--ksf-shadow-float` | `inset 0 1px var(--ksf-edge),0 0 0 .6px var(--ksf-contact),0 2px 3px -1px var(--ksf-contact),0 12px 26px -11px var(--ksf-umbra)` |

正文、辅助文字与主操作文字在背景／分区／浮层上按 4.5:1 核对；主色上文字、选区与语义色使用表中规定的搭配。交互边界与焦点轮廓按 3:1 核对；轻边界只用于装饰分隔。透明遮罩不作为正文底色。组件最终的可读性仍取决于实际字号、背景、层级和使用方式。
