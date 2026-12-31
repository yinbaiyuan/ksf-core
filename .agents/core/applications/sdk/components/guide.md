# KSF 组件逐项指南 · 书布与瓷白 V2.0

由 DESIGN.md 与组件契约生成。用稳定编号检索。先读[尺寸、状态和交互](../DESIGN.md)，再按本页找到组件职责、接入限制与真实示例。文中的可用状态指本 SDK 的目录，目标支持需另行核对。

正文按公开目录顺序排列。组合范式只使用各自声明的组件。无独立导出时按示例组合，不能把范式名称当作导入。

## 基础呈现与规范

标题、数值和快捷键分别承担层级、比较、可达性。数字用等宽字形。小图形先去除多余尾部，再在 1× 和 2× 比较主体。局部深色只改变本容器。

### FND-01 · 主题颜色 / Theme Colors

提供浅深语义色、CSS变量和宿主主题绑定。

**设计与验收**

- 材质结构　白纸、石墨、语义墨色及独立的钴蓝键面。
- 状态与动作　同一控件并置浅深色，比较正文、辅助字、焦点和失效态。
- 中断与边界　切换只重算当前作用域，撤去局部主题后跟随宿主。

推荐先试 [浅深主题色板](../src/component-examples/theme-tokens.tsx)。选择色块，对照两种主题，复制对应的 CSS 变量。

- `@ksf/sdk/theme`。提供语义颜色、CSS变量和DOM主题订阅。
- 应用负责决定布局与组件，建立自己的主题范围并释放订阅。
- 接入前核对 普通DOM接入时引入theme.css并在dispose释放bindTheme。 themeVars跟随范围，themeColors是原始色值。

- [`theme.dom`](../src/component-examples/theme-dom.ts) 普通DOM主题接入。只绑定应用自有容器，卸载时释放。
- [`theme.semantic-feedback`](../src/component-examples/theme-semantic-feedback.tsx) 语义反馈颜色。比较成功、警告与失败提示的文字和底色。
- [`theme.nested-boundaries`](../src/component-examples/theme-nested-boundaries.tsx) 浅深局部主题边界。在同一窗口对照局部明暗主题。
- [`theme.tokens`](../src/component-examples/theme-tokens.tsx) 浅深主题色板。选择色块，对照两种主题，复制对应的 CSS 变量。

### FND-02 · 文本排版 / Typography

统一正文、标题、辅助文字和行内代码的基本表达。

**设计与验收**

- 材质结构　标题收紧，正文保留呼吸，数字等宽。
- 状态与动作　缩窄时按层级换行，复制和编辑反馈停在原行。
- 中断与边界　退出编辑保留原文字与选择，静态正文不动。

推荐先试 [中文与数字排版](../src/component-examples/typography-basic.tsx)。切换文本样本，比较标题、正文与注释的字号和行高。

- `@ksf/sdk/typography`。统一正文、标题、辅助文字和行内代码的基本表达。
- 应用负责内容、组合方式、布局及实际业务行为。
- 接入前核对 在View或公共主题边界内使用，正文默认继承当前文字颜色。 标题level按文档结构选择；预设标题、段落间距参考Ant6.7.1，可由应用CSS覆盖。 Text/Heading/InlineCode保留原生语义、属性和ref。
- 能力边界 富内容中间省略及自动测量工具提示后续评估；不使用Ant内部测量模型。

- [`typography.basic`](../src/component-examples/typography-basic.tsx) 中文与数字排版。切换文本样本，比较标题、正文与注释的字号和行高。
- [`typography.states`](../src/component-examples/typography-states.tsx) 变体、状态与键盘操作。真实操作与KSF公共接口。
- [`typography.headings`](../src/component-examples/typography-headings.tsx) 标题层级。比较文档标题、章节和小节的字号。
- [`typography.text-types`](../src/component-examples/typography-text-types.tsx) 文本语义与修饰。用强调、删除线等标出文字用途。
- [`typography.shimmer`](../src/component-examples/typography-shimmer.tsx) 文字流光。查看亮面经过文字时的可读性。
- [`typography.editable`](../src/component-examples/typography-editable.tsx) 可编辑文本。进入编辑状态，试着改写这段文字。
- [`typography.copyable`](../src/component-examples/typography-copyable.tsx) 复制与自定义复制内容。比较显示的文字和复制到剪贴板的内容。
- [`typography.ellipsis`](../src/component-examples/typography-ellipsis.tsx) 多行省略。缩窄文本区域，检查最后一行的省略号。
- [`typography.ellipsis-controlled`](../src/component-examples/typography-ellipsis-controlled.tsx) 受控展开与收起。展开全文，再收起回到摘要。
- [`typography.ellipsis-middle`](../src/component-examples/typography-ellipsis-middle.tsx) 保留尾部的中间省略。缩小宽度，仍能辨认文件末尾。
- [`typography.suffix`](../src/component-examples/typography-suffix.tsx) 省略与独立后缀。正文被省略后，后缀仍可阅读。
- [`typography.in-table`](../src/component-examples/typography-in-table.tsx) 表格中的长文本。比较长短内容对列宽和行高的影响。

### FND-03 · 图标 / Icon

统一图标尺寸、颜色继承与装饰/语义图标的可访问名称。

**设计与验收**

- 材质结构　线性符号校准视重，写实工具用独立物件。
- 状态与动作　装饰图安静，命令图只响应所属按钮。
- 中断与边界　去掉图标后按钮仍有明确的无障碍名称。

推荐先试 [图标尺寸与旋转](../src/component-examples/icon-basic.tsx)。选择图形，按实际像素查看大小与旋转中心。

- `@ksf/sdk/icon`。统一图标尺寸、颜色继承与装饰/语义图标的可访问名称。
- 应用负责内容、组合方式、布局及实际业务行为。
- 接入前核对 应用自行按需传入SVG组件；标准示例使用本地SVG，也可采用兼容的第三方图标组件，不强制安装图标库。 独立表达含义时设置label；有相邻文字的装饰图标可省略label。 点击与键盘交互使用外层Button或链接，不把Icon当作图标按钮。
- 能力边界 不提供图标检索服务、全量图标集合或点击行为。

- [`icon.basic`](../src/component-examples/icon-basic.tsx) 图标尺寸与旋转。选择图形，按实际像素查看大小与旋转中心。
- [`icon.states`](../src/component-examples/icon-states.tsx) 变体、状态与键盘操作。真实操作与KSF公共接口。
- [`icon.sizes`](../src/component-examples/icon-sizes.tsx) 图标尺寸与文字对齐。比较图形与相邻文字的基线。
- [`icon.semantic`](../src/component-examples/icon-semantic.tsx) 语义色与多色SVG。对照跟随文字颜色的图标和保留原色的图形。
- [`icon.custom-svg`](../src/component-examples/icon-custom-svg.tsx) 应用自有SVG。将应用自有的 SVG 放入统一尺寸框。
- [`icon.motion`](../src/component-examples/icon-motion.tsx) 旋转与减少动态设置。在系统中减少动态效果，观察旋转变化。

### FND-04 · 快捷键提示 / Kbd

清晰呈现按键与组合键符号。

**设计与验收**

- 材质结构　快捷键名为平面细边标记，保留等宽字和窄底边。
- 状态与动作　组合键同基线，操作系统差异交给调用者标注。
- 中断与边界　展示键名不截获键盘事件。

推荐先试 [跨平台按键提示](../src/component-examples/kbd-basic.tsx)。切换系统，按住一行预览组合键。这里不注册快捷键。

- `@ksf/sdk/kbd`。清晰呈现按键与组合键符号。
- 应用负责内容、组合方式、布局及实际业务行为。
- 接入前核对 按键文字和平台差异由应用提供；符号可用aria-label补充可读名称。 Kbd仅呈现原生kbd，不监听键盘、不注册命令、不获得全局快捷键。 实际快捷键继续通过应用已支持的SDK命令能力处理。
- 能力边界 不注册快捷键、监听键盘或管理命令作用域。

- [`kbd.basic`](../src/component-examples/kbd-basic.tsx) 跨平台按键提示。切换系统，按住一行预览组合键。这里不注册快捷键。
- [`kbd.combinations`](../src/component-examples/kbd-combinations.tsx) 组合键与中文名称。查看多个键如何组合成一条快捷键提示。
- [`kbd.inline`](../src/component-examples/kbd-inline.tsx) 正文与操作说明。对照行内键帽和独立的操作指引。
- [`kbd.custom-style`](../src/component-examples/kbd-custom-style.tsx) 自定义显示样式。比较自定义键帽的边线和字色。

### FND-05 · 文字动效 / AnimatedText

文字动效，使用KSF主题、公共属性与独立窗口状态。

**设计与验收**

- 材质结构　保留原字阶与行框，光线限制在字形内。
- 状态与动作　按词或字出现，终态能完整阅读。
- 中断与边界　减少动态时直达全文，保留读屏顺序。

推荐先试 [文字摆动](../src/component-examples/kokonut-cradle-text.tsx)。用指针拨动文字，观察相邻文字如何传递动量。

- `@ksf/sdk/animated-text`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.cradle-text`](../src/component-examples/kokonut-cradle-text.tsx) 文字摆动。用指针拨动文字，观察相邻文字如何传递动量。
- [`kokonut.type-writer`](../src/component-examples/kokonut-type-writer.tsx) 打字、纠错、擦除与光标。打字、纠错、擦除与光标。
- [`kokonut.swoosh-text`](../src/component-examples/kokonut-swoosh-text.tsx) 材质立体、光线与按压。材质立体、光线与按压。
- [`kokonut.plucked-text`](../src/component-examples/kokonut-plucked-text.tsx) 拨动文字与弦线回弹。拨动文字与弦线回弹。
- [`kokonut.glitch-text`](../src/component-examples/kokonut-glitch-text.tsx) 切片、错位与双影。切片、错位与双影。
- [`kokonut.dynamic-text`](../src/component-examples/kokonut-dynamic-text.tsx) 共享字母移动与替换。共享字母移动与替换。
- [`kokonut.marker-text`](../src/component-examples/kokonut-marker-text.tsx) 顺序绘制高亮标记。顺序绘制高亮标记。
- [`kokonut.shadow-text`](../src/component-examples/kokonut-shadow-text.tsx) 时钟日影与指针灯光。时钟日影与指针灯光。
- [`kokonut.split-flap-text`](../src/component-examples/kokonut-split-flap-text.tsx) 翻牌、相邻节拍与更新。翻牌、相邻节拍与更新。
- [`kokonut.marker-text-underline`](../src/component-examples/kokonut-marker-text-underline.tsx) 下划线标记。下划线标记。
- [`kokonut.marker-text-circle`](../src/component-examples/kokonut-marker-text-circle.tsx) 圈注标记。圈注标记。
- [`kokonut.marker-text-box`](../src/component-examples/kokonut-marker-text-box.tsx) 框选标记。框选标记。
- [`kokonut.marker-text-strike`](../src/component-examples/kokonut-marker-text-strike.tsx) 删除线标记。删除线标记。
- [`kokonut.dynamic-text-states`](../src/component-examples/kokonut-dynamic-text-states.tsx) 中文组合、空内容与静态替代。中文组合、空内容与静态替代。
- [`kokonut.dynamic-text-decode`](../src/component-examples/kokonut-dynamic-text-decode.tsx) 解码进入与可交互替换。按字素逐步解码，减少动态时直接呈现完整文字。

## 布局与容器

以白纸承载正文，分栏只在可操作边缘出现短线。面板宽度按自身容器测量，调整时焦点与滚动位置保留。窄窗先收装饰，再把次要栏变成抽屉。

### LAY-01 · 布局容器 / View

承载内容、横纵布局与局部主题边界。

**设计与验收**

- 材质结构　容器平铺，排布示例用浅底和间隔区分内容。
- 状态与动作　按真实宽度调整横纵组合，主题只向下传递。
- 中断与边界　撤去覆盖继承上层，保留子项状态。

推荐先试 [方向与间距](../src/component-examples/view-gap.tsx)。切换横排和竖排，拖动滑块调整房间之间的距离。

- `@ksf/sdk/view`。基础flex容器、间距与对齐、原生div属性及ref、主题继承。
- 应用负责内容、间距、尺寸、布局及清理生命周期。
- 接入前核对 主题继承仍由View／宿主机制承担。 响应式尺寸与业务内容由应用控制。

- [`view.basic`](../src/component-examples/view-basic.tsx) 基础布局。静态横纵布局，局部主题可覆盖。
- [`view.flex`](../src/component-examples/view-flex.tsx) 排列与换行。横向排列、间距、对齐和空间不足时换行。
- [`view.directions`](../src/component-examples/view-directions.tsx) 水平与垂直布局。同一组内容横排或竖排，观察阅读顺序。
- [`view.alignment`](../src/component-examples/view-alignment.tsx) 主轴与交叉轴对齐。比较元素沿主轴和交叉轴的起点。
- [`view.gap`](../src/component-examples/view-gap.tsx) 方向与间距。切换横排和竖排，拖动滑块调整房间之间的距离。
- [`view.wrap`](../src/component-examples/view-wrap.tsx) 自动换行。缩小容器，放不下的元素移到下一行。
- [`view.combination`](../src/component-examples/view-combination.tsx) 弹性内容组合。比较固定区和可伸缩区如何分配余量。
- [`view.nested-theme`](../src/component-examples/view-nested-theme.tsx) 局部主题继承。查看子区域如何继承或覆盖父级配色。

### LAY-02 · 网格布局 / Grid

用行列网格组织内容并适应容器宽度。

**设计与验收**

- 材质结构　格子保持平面，边线标出列宽与跨度。
- 状态与动作　容器不足就降列，宽内容允许断行。
- 中断与边界　缩放回来恢复列数，键盘顺序和 DOM 顺序一致。

推荐先试 [列数与跨度](../src/component-examples/grid-basic.tsx)。改变列数，再让首项独占两列，观察其他格子如何换行。

- `@ksf/sdk/grid`。用行列网格组织内容并适应容器宽度。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`grid.basic`](../src/component-examples/grid-basic.tsx) 列数与跨度。改变列数，再让首项独占两列，观察其他格子如何换行。
- [`grid.spans`](../src/component-examples/grid-spans.tsx) 跨行跨列。用跨度表达内容主次。
- [`grid.columns`](../src/component-examples/grid-columns.tsx) 基础列与跨度。比较单列元素与跨列元素占用的空间。
- [`grid.gaps`](../src/component-examples/grid-gaps.tsx) 行列间隔。对照行距与列距如何分配。
- [`grid.offset`](../src/component-examples/grid-offset.tsx) 列起点与偏移。观察元素从指定列开始后的空白。
- [`grid.order`](../src/component-examples/grid-order.tsx) 显示排序。比较画面顺序与数据顺序。
- [`grid.alignment`](../src/component-examples/grid-alignment.tsx) 网格对齐。比较不同大小内容在网格中的落点。
- [`grid.flex-fill`](../src/component-examples/grid-flex-fill.tsx) 固定列与弹性填充。调整容器宽度，固定列不随剩余空间伸缩。
- [`grid.responsive`](../src/component-examples/grid-responsive.tsx) 响应式自动列。拖窄容器，观察每行容纳的列数。
- [`grid.playground`](../src/component-examples/grid-playground.tsx) 栅格配置器。修改栅格参数，对照实际布局。
- [`grid.container-size`](../src/component-examples/grid-container-size.tsx) 基于容器的尺寸监听。改变容器宽度，查看尺寸反馈。
- [`grid.native-style`](../src/component-examples/grid-native-style.tsx) 自定义网格外观。区分网格本身和单元格的背景。

### LAY-03 · 可调整分栏 / SplitView

管理相邻面板的比例、拖动分隔与最小尺寸。

**设计与验收**

- 材质结构　接缝处保留窄凹槽和抓取纹。
- 状态与动作　按住边界按比例调整两侧，键盘可以微调。
- 中断与边界　失去捕获清理拖动，分栏不突破最小尺寸。

推荐先试 [三栏场景编辑器](../src/component-examples/split-view-basic.tsx)。拖动分隔条，或用方向键调宽。选中左侧场景可联动两栏。

- `@ksf/sdk/split-view`。管理相邻面板的比例、拖动分隔与最小尺寸。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 为分栏提供明确的可用尺寸，垂直方向必须约束高度。 方向键调整10px，Shift调整40px，Home／End到边界，Enter切换相邻可收起面板。 比例与收起状态属于应用，不写入本地存储。
- 能力边界 多面板嵌套可由应用组合，Ant内部panels机制不移植。

- [`split-view.basic`](../src/component-examples/split-view-basic.tsx) 三栏场景编辑器。拖动分隔条，或用方向键调宽。选中左侧场景可联动两栏。
- [`split-view.vertical`](../src/component-examples/split-view-vertical.tsx) 上下分栏。内容与输出区的垂直空间分配。
- [`split-view.controlled`](../src/component-examples/split-view-controlled.tsx) 受控尺寸。拖动分隔线，对照外部保存的面板比例。
- [`split-view.constraints`](../src/component-examples/split-view-constraints.tsx) 最小与最大尺寸。拖至两端，核对面板尺寸边界。
- [`split-view.collapsible`](../src/component-examples/split-view-collapsible.tsx) 可折叠面板。收起一侧面板，再恢复查看内容。
- [`split-view.collapse-icons`](../src/component-examples/split-view-collapse-icons.tsx) 折叠控制显示方式。检查不同显示策略下的折叠入口。
- [`split-view.multiple`](../src/component-examples/split-view-multiple.tsx) 三面板。分别移动两条分隔线，查看中间区域。
- [`split-view.nested`](../src/component-examples/split-view-nested.tsx) 嵌套分割布局。分别拖动外层和内层边界。
- [`split-view.deferred`](../src/component-examples/split-view-deferred.tsx) 释放后提交尺寸。拖动时预览，松手时才提交新尺寸。
- [`split-view.disabled`](../src/component-examples/split-view-disabled.tsx) 停用尺寸调整。确认停用的分隔线不会改变布局。
- [`split-view.reset`](../src/component-examples/split-view-reset.tsx) 双击重置与键盘。聚焦分隔线用方向键微调，双击恢复。
- [`split-view.custom-style`](../src/component-examples/split-view-custom-style.tsx) 自定义分割容器。改变外框后检查把手和面板边界。

### LAY-04 · 滚动区域 / ScrollArea

限定内容滚动范围，保留键盘滚动与可访问性。

**设计与验收**

- 材质结构　内容边界干净，滚动条贴边。
- 状态与动作　只移动溢出的轴，聚焦项滚到可视位置。
- 中断与边界　释放指针后交回原生滚动，保留阅读位置。

推荐先试 [独立滚动与定位](../src/component-examples/scroll-area-basic.tsx)。滚动日志查看进度，或直接定位到最新记录。

- `@ksf/sdk/scroll-area`。限定内容滚动范围，保留键盘滚动与可访问性。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`scroll-area.basic`](../src/component-examples/scroll-area-basic.tsx) 独立滚动与定位。滚动日志查看进度，或直接定位到最新记录。
- [`scroll-area.both`](../src/component-examples/scroll-area-both.tsx) 双向滚动。宽内容与长内容独立滚动。
- [`scroll-area.horizontal`](../src/component-examples/scroll-area-horizontal.tsx) 水平滚动。横向滚动查看右侧内容。
- [`scroll-area.keyboard`](../src/component-examples/scroll-area-keyboard.tsx) 原生键盘与焦点。聚焦滚动区后尝试方向键和翻页键。
- [`scroll-area.programmatic`](../src/component-examples/scroll-area-programmatic.tsx) 原生ref定位。通过元素引用移动到指定位置。

### LAY-05 · 分隔线 / Divider

表达内容分组的水平或垂直边界。

**设计与验收**

- 材质结构　一条低对比印刷线，可有下缘亮边。
- 状态与动作　横纵方向分别承接上下文，文字留出断口。
- 中断与边界　无交互与键盘停靠点。

推荐先试 [分隔样式](../src/component-examples/divider-basic.tsx)。比较实线、虚线和点线在小标题两侧的效果。

- `@ksf/sdk/divider`。表达内容分组的水平或垂直边界。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`divider.basic`](../src/component-examples/divider-basic.tsx) 分隔样式。比较实线、虚线和点线在小标题两侧的效果。
- [`divider.vertical`](../src/component-examples/divider-vertical.tsx) 行内分组。同一行内的装饰性边界。
- [`divider.horizontal`](../src/component-examples/divider-horizontal.tsx) 水平分割。在两块内容之间保留一条水平界线。
- [`divider.titles`](../src/component-examples/divider-titles.tsx) 标题对齐。比较标题靠左、居中与靠右时的线长。
- [`divider.spacing`](../src/component-examples/divider-spacing.tsx) 分割间距。核对分割线上下的留白。
- [`divider.plain`](../src/component-examples/divider-plain.tsx) 正文样式标题。比较正文标题与强调标题的字重。
- [`divider.line-variants`](../src/component-examples/divider-line-variants.tsx) 实线虚线与点线。在同一背景上对照三种线型。
- [`divider.custom-style`](../src/component-examples/divider-custom-style.tsx) 自定义边界色。查看自定义描边在当前主题中的可见性。

### LAY-06 · 固定比例区域 / AspectRatio

为图片、视频和预览内容保留稳定宽高比。

**预研设计，尚未实现**

- 材质结构　媒体槽在内容到达前占稳比例。
- 状态与动作　按宽度等比例计算高度，明确裁切或留白。
- 中断与边界　媒体失败时保留尺寸与替代说明。

待实现。没有正式导出或可执行例子。

### LAY-07 · 瀑布流布局 / Masonry

组织不等高媒体条目并适应容器。

**设计与验收**

- 材质结构　文章为平面纸页，留白区分列与行。
- 状态与动作　图片完成加载后只移动受影响的后续条目。
- 中断与边界　缩窄后按阅读顺序检索，不让旧坐标残留。

推荐先试 [按最短列排布](../src/component-examples/masonry-basic.tsx)。改变单张作品的高度，观察后续作品如何填入空位。

- `@ksf/sdk/masonry`。组织不等高媒体条目并适应容器。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 未提供虚拟化、上游order与sequential分配选项。

- [`masonry.basic`](../src/component-examples/masonry-basic.tsx) 按最短列排布。改变单张作品的高度，观察后续作品如何填入空位。
- [`masonry.columns`](../src/component-examples/masonry-columns.tsx) 固定列数。切换列数，保留资料阅读顺序。
- [`masonry.responsive`](../src/component-examples/masonry-responsive.tsx) 自适应列宽。缩小容器，比较列数和各列宽度。
- [`masonry.images`](../src/component-examples/masonry-images.tsx) 图片内容。对照不同比例图片的落位。
- [`masonry.dynamic`](../src/component-examples/masonry-dynamic.tsx) 动态增删内容。增加或移除条目，观察相邻列重新排布。
- [`masonry.gaps`](../src/component-examples/masonry-gaps.tsx) 列数与间距。比较列数与留白对阅读密度的影响。

### LAY-08 · 部件网格 / BentoGrid

部件网格，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　抓手与内容面分离，角标指示可调整处。
- 状态与动作　拖动时显示可落位置，邻项以格为单位让位。
- 中断与边界　取消恢复最后确认的格位，子控件不触发移动。

推荐先试 [调整工作区部件](../src/component-examples/kokonut-bento-grid.tsx)。拖动右上角手柄排序，拉动右下角调整宽度。

- `@ksf/sdk/bento-grid`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.bento-grid`](../src/component-examples/kokonut-bento-grid.tsx) 调整工作区部件。拖动右上角手柄排序，拉动右下角调整宽度。
- [`kokonut.bento-grid-states`](../src/component-examples/kokonut-bento-grid-states.tsx) 只读看板与空内容。基础、特色交互与状态边界；数据和动作由当前示例持有。

### LAY-09 · 应用布局 / AppLayout

组织应用内部页头、侧栏、内容与页脚。

**设计与验收**

- 材质结构　主区平铺，导航当前项以色带和侧标定位。
- 状态与动作　先压缩留白再收侧栏，工具栏独立于内容滚动。
- 中断与边界　重新展开回到此前章节，保持主内容编辑。

推荐先试 [导航与内容区](../src/component-examples/app-layout-basic.tsx)。选择房间切换设备，收起导航让出阅读空间。

- `@ksf/sdk/app-layout`。组织应用内部页头、侧栏、内容与页脚。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 只组织应用内容，不控制宿主标题栏或窗口。 窗口控制仍使用KSF SDK。

- [`app-layout.basic`](../src/component-examples/app-layout-basic.tsx) 导航与内容区。选择房间切换设备，收起导航让出阅读空间。
- [`app-layout.simple`](../src/component-examples/app-layout-simple.tsx) 简单内容页。省略侧栏的纵向布局。
- [`app-layout.top`](../src/component-examples/app-layout-top.tsx) 上中下结构。查看页头、正文与页脚的分配。
- [`app-layout.top-side`](../src/component-examples/app-layout-top-side.tsx) 顶部与侧边导航。对照顶部入口与侧栏分组的层级。
- [`app-layout.side`](../src/component-examples/app-layout-side.tsx) 侧边布局。比较导航区与工作区各自的宽度。
- [`app-layout.custom-trigger`](../src/component-examples/app-layout-custom-trigger.tsx) 自定义收起按钮。用自定义入口收放侧栏。
- [`app-layout.overlay-menu`](../src/component-examples/app-layout-overlay-menu.tsx) 折叠覆盖式导航。打开浮在正文上方的导航后再收起。
- [`app-layout.responsive`](../src/component-examples/app-layout-responsive.tsx) 随容器收起导航。缩窄容器，观察导航何时折叠。
- [`app-layout.fixed-header`](../src/component-examples/app-layout-fixed-header.tsx) 固定头部与内容滚动。滚动正文，检查页头是否保持原位。
- [`app-layout.fixed-sidebar`](../src/component-examples/app-layout-fixed-sidebar.tsx) 侧栏与正文独立滚动。分别滚动目录和正文，两处互不带动。

### LAY-10 · 间距组合 / Space

统一相邻内容的排列、间距与紧凑连接。

**设计与验收**

- 材质结构　沿同一文字或控件基线排列。
- 状态与动作　按真实子项换行，隐藏项不留空隙。
- 中断与边界　切换方向时保留焦点与逻辑顺序。

推荐先试 [独立与紧凑排列](../src/component-examples/space-basic.tsx)。切换按钮间距，点按加减键调整下方标尺。

- `@ksf/sdk/space`。统一相邻内容的排列、间距与紧凑连接。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`space.basic`](../src/component-examples/space-basic.tsx) 独立与紧凑排列。切换按钮间距，点按加减键调整下方标尺。
- [`space.compact`](../src/component-examples/space-compact.tsx) 紧凑连接。连接相邻按钮并保留各自操作。
- [`space.vertical`](../src/component-examples/space-vertical.tsx) 垂直间距。对照纵向排列时的相邻间隔。
- [`space.sizes`](../src/component-examples/space-sizes.tsx) 动态间距大小。调整间隔，观察同组内容同步移动。
- [`space.align`](../src/component-examples/space-align.tsx) 交叉轴对齐。比较高矮不同的元素如何对齐。
- [`space.wrap`](../src/component-examples/space-wrap.tsx) 自动换行。缩窄父容器，末尾项目自动换行。
- [`space.separator`](../src/component-examples/space-separator.tsx) 内容分隔符。用分隔符区分相邻操作。
- [`space.compact-fields`](../src/component-examples/space-compact-fields.tsx) 输入与按钮组合。检查输入区与执行按钮相接的边缘。
- [`space.compact-buttons`](../src/component-examples/space-compact-buttons.tsx) 紧凑按钮。查看并排操作共用的边界。
- [`space.compact-vertical`](../src/component-examples/space-compact-vertical.tsx) 垂直紧凑按钮。检查上下相邻按钮的圆角和焦点。

### LAY-11 · 吸附定位 / Affix

在所属滚动区域内保持内容可见。

**设计与验收**

- 材质结构　仅吸附后显出短接触影。
- 状态与动作　跟随指定容器边缘，原位留同尺寸占位。
- 中断与边界　离开边界回流，卸载解除监听。

推荐先试 [容器内吸附](../src/component-examples/affix-basic.tsx)。向下滚动清单，观察标题吸附和回到原位。

- `@ksf/sdk/affix`。在所属滚动区域内保持内容可见。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`affix.basic`](../src/component-examples/affix-basic.tsx) 容器内吸附。向下滚动清单，观察标题吸附和回到原位。
- [`affix.offset`](../src/component-examples/affix-offset.tsx) 带偏移的吸附。在所属滚动区域内保留顶部间距。
- [`affix.scroll-target`](../src/component-examples/affix-scroll-target.tsx) 指定内容容器内固定。滚动示例区域，检查固定元素的参照容器。
- [`affix.position-feedback`](../src/component-examples/affix-position-feedback.tsx) 固定位置变化反馈。滚过临界点，查看固定状态变化。

### LAY-12 · 交互背景 / BackgroundEffect

交互背景，使用KSF主题、公共属性与独立窗口状态。

**设计与验收**

- 材质结构　色场压在正文之后，保留内容对比。
- 状态与动作　低幅响应光标或时间，控制区独立。
- 中断与边界　暂停、离屏及减少动态时显示静帧。

推荐先试 [网点与放大镜](../src/component-examples/kokonut-halftone-background.tsx)。移动指针局部放大网点，切换密度比较印刷质感。

- `@ksf/sdk/background-effect`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.halftone-background`](../src/component-examples/kokonut-halftone-background.tsx) 网点与放大镜。移动指针局部放大网点，切换密度比较印刷质感。
- [`kokonut.shape-hero`](../src/component-examples/kokonut-shape-hero.tsx) 形状落下、堆叠与拖动抛掷。拖动形状，松手把它抛出去。
- [`kokonut.background-paths`](../src/component-examples/kokonut-background-paths.tsx) 流动线带与指针避让。移动指针，让线条从两侧绕开。
- [`kokonut.dot-field`](../src/component-examples/kokonut-dot-field.tsx) 点阵膜、划动与点击涟漪。轻点画面，观察涟漪沿网点传播。
- [`kokonut.flow-field`](../src/component-examples/kokonut-flow-field.tsx) 流线、尾迹与点击扰动。划过流线留下尾迹，点击吹起阵风。
- [`kokonut.topo-background`](../src/component-examples/kokonut-topo-background.tsx) 等高线、浮动与交互波纹。移动指针，观察等高线和标高变化。
- [`kokonut.drape-background`](../src/component-examples/kokonut-drape-background.tsx) 帘布、微风与推拉。拖动布面，松手观察褶皱回落。
- [`kokonut.ink-background`](../src/component-examples/kokonut-ink-background.tsx) 墨迹文字、搅动与重新聚合。拖动打散文字，松手后等待它重新聚合。
- [`kokonut.caustics-background`](../src/component-examples/kokonut-caustics-background.tsx) 水底光纹与点击波环。轻点水面，让光斑随波纹移动。
- [`kokonut.rain-glass-background`](../src/component-examples/kokonut-rain-glass-background.tsx) 雨滴、雾层与拖动擦拭。按住并拖动，擦开玻璃上的雾气。
- [`kokonut.background-paths-static`](../src/component-examples/kokonut-background-paths-static.tsx) 静态背景与非交互内容。静态背景与非交互内容。

### LAY-13 · 层级面板 / StackPanel

层级面板，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　上层是纸页，下层只露边界。
- 状态与动作　深入时保留父级位置，返回时揭开上一页。
- 中断与边界　快速返回不留下重叠的可聚焦层。

推荐先试 [层级设置与返回](../src/component-examples/kokonut-stack-panel.tsx)。进入子页修改示例设置，按 Esc 返回查看结果。

- `@ksf/sdk/stack-panel`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.stack-panel`](../src/component-examples/kokonut-stack-panel.tsx) 层级设置与返回。进入子页修改示例设置，按 Esc 返回查看结果。
- [`kokonut.stack-panel-states`](../src/component-examples/kokonut-stack-panel-states.tsx) 拒绝导航与空页面。尝试进入下一层，再检查无可用页面时的入口。

## 操作与命令

单行按钮取 24、32、40，图标键等宽。主工具用上图下文，点击整项，溢出时整项进入更多。加载与禁用保留原占位，重复提交只执行一次。

### ACT-01 · 按钮 / Button

提供常规、主要和轻量操作入口，保留原生按钮行为。

**设计与验收**

- 材质结构　瓷白常规键与钴蓝主键，薄底沿承托点阵。
- 状态与动作　偏心施力改变倾角和接触影，动作点阵聚合后落座。
- 中断与边界　移出或取消收回，等待态防重复，失败仍能重试。

推荐先试 [提交与完成](../src/component-examples/button-refraction.tsx)。按住一端再松开，看箭头聚成圆环和对勾。仅本地模拟。

- `@ksf/sdk/button`。按钮层级、语义色、图文排布、尺寸、执行状态及原生属性/ref。
- 应用负责事件回调、保存或网络请求、异步反馈、是否禁用及可访问名称。 导航使用链接；表单提交显式声明 type="submit"。
- 接入前核对 通过View或bindTheme继承KSF主题。 异步请求、失败处理和危险操作确认由应用控制。 纯图标提供aria-label，导航使用Link。
- 能力边界 Ant的预置多色调色板和内部样式语义节点不照搬；应用沿KSF语义色与原生style扩展。

- [`button.basic`](../src/component-examples/button-basic.tsx) 操作层级。实心、描边、轻填充、文字及虚线操作。
- [`button.content`](../src/component-examples/button-content.tsx) 图标与宽度。前后图标、纯图标及撑满宽度。
- [`button.sizes`](../src/component-examples/button-sizes.tsx) 尺寸与形状。三种尺寸、圆角及禁用。
- [`button.wave`](../src/component-examples/button-wave.tsx) 点击反馈。默认点击外扩波纹、连续激活与单组件关闭；尊重减少动态效果。
- [`button.loading`](../src/component-examples/button-loading.tsx) 异步反馈。模拟保存、加载防重复点击及失败重试。
- [`button.danger`](../src/component-examples/button-danger.tsx) 危险操作。危险语义与可恢复的示例。
- [`button.form-submit`](../src/component-examples/button-form.tsx) 原生表单。原生提交与重置。
- [`button.composition`](../src/component-examples/button-composition.tsx) 组合操作区。保存、取消和窗口内更多菜单。
- [`button.variants`](../src/component-examples/button-variants.tsx) 按钮层级。对比主操作、次操作和低强调操作。
- [`button.tone-variants`](../src/component-examples/button-tone-variants.tsx) 语义色与变体。在不同底色上辨认操作语义和强调程度。
- [`button.icons`](../src/component-examples/button-icons.tsx) 图标按钮与图标形状。比较只含图标的方键和圆键。
- [`button.icon-placement`](../src/component-examples/button-icon-placement.tsx) 前置与后置图标。将图标放在文字前后，比较方向提示。
- [`button.disabled`](../src/component-examples/button-disabled.tsx) 不可用状态。禁用后点击不触发操作。
- [`button.ghost`](../src/component-examples/button-ghost.tsx) 透明背景按钮。把透明按钮放在有色背景上查看边界。
- [`button.full-width`](../src/component-examples/button-full-width.tsx) 占满容器。改变可用宽度，按钮随父容器伸缩。
- [`button.gradient`](../src/component-examples/button-gradient.tsx) 原生样式渐变。用原生样式改变键面渐变。
- [`button.chinese-labels`](../src/component-examples/button-chinese-labels.tsx) 中文文案与间距。对照短中文标题与长文案的字距。
- [`button.custom-disabled`](../src/component-examples/button-custom-disabled.tsx) 自定义禁用背景。检查禁用时自定义底色与文字的对比。
- [`button.root-style`](../src/component-examples/button-root-style.tsx) 自定义原生样式。调整原生样式时保留按钮操作。
- [`button.controlled-loading`](../src/component-examples/button-controlled-loading.tsx) 受控加载与结束。由调用方控制等待状态，结束后恢复点击。
- [`button.refraction`](../src/component-examples/button-refraction.tsx) 提交与完成。按住一端再松开，看箭头聚成圆环和对勾。仅本地模拟。

### ACT-02 · 图标按钮 / IconButton

提供紧凑的单图标操作，并要求清楚的可访问名称。

**设计与验收**

- 材质结构　正方形热区内按符号真实轮廓居中。
- 状态与动作　悬停沿语义轻移笔画，按下缩短底边。
- 中断与边界　取消返回原姿，禁用仍能辨认用途。

推荐先试 [图标按钮示例](../src/component-examples/icon-button-basic.tsx)。仅修改窗口内示例状态；不保存业务数据或执行外部命令。

- `@ksf/sdk/icon-button`。提供紧凑的单图标操作，并要求清楚的可访问名称。
- 应用负责业务命令回调、异步状态和内容。
- 接入前核对 复用Button与Icon，label必需；不新建第二套按钮底座。 在View或公共主题边界内使用，间距和业务回调由应用提供。
- 能力边界 复用Button与Icon，label必需；不新建第二套按钮底座。

- [`icon-button.basic`](../src/component-examples/icon-button-basic.tsx) 图标按钮示例。仅修改窗口内示例状态；不保存业务数据或执行外部命令。
- [`icon-button.states`](../src/component-examples/icon-button-states.tsx) 变体、状态与键盘操作。真实操作与KSF公共接口。
- [`icon-button.sizes`](../src/component-examples/icon-button-sizes.tsx) 图标按钮尺寸。对照紧凑与常规尺寸的命中范围。
- [`icon-button.variants`](../src/component-examples/icon-button-variants.tsx) 图标按钮视觉层级。比较相同图形在不同强调层级下的外观。
- [`icon-button.shapes`](../src/component-examples/icon-button-shapes.tsx) 圆形与方形。对照两种轮廓与周围控件的间距。
- [`icon-button.toggle`](../src/component-examples/icon-button-toggle.tsx) 可切换的收藏状态。点击收藏，再次点击恢复。
- [`icon-button.unavailable`](../src/component-examples/icon-button-unavailable.tsx) 禁用与加载。等待和禁用期间均不可重复提交。

### ACT-03 · 按钮组 / ButtonGroup

组织一组相关操作的排列、边界与键盘顺序。

**设计与验收**

- 材质结构　连续命令共用凸键组，锁定项保持下沉。
- 状态与动作　只有被按的键下沉，相邻轮廓稳定。
- 中断与边界　移出恢复整排基线，不串触相邻命令。

推荐先试 [按钮组示例](../src/component-examples/button-group-basic.tsx)。仅修改窗口内示例状态；不保存业务数据或执行外部命令。

- `@ksf/sdk/button-group`。组织一组相关操作的排列、边界与键盘顺序。
- 应用负责业务命令回调、异步状态和内容。
- 接入前核对 只组织按钮排列和分组；保留各按钮的原生Tab顺序，不假定单选或多选。 在View或公共主题边界内使用，间距和业务回调由应用提供。
- 能力边界 只组织按钮排列和分组；保留各按钮的原生Tab顺序，不假定单选或多选。

- [`button-group.basic`](../src/component-examples/button-group-basic.tsx) 按钮组示例。仅修改窗口内示例状态；不保存业务数据或执行外部命令。
- [`button-group.states`](../src/component-examples/button-group-states.tsx) 变体、状态与键盘操作。真实操作与KSF公共接口。
- [`button-group.attached`](../src/component-examples/button-group-attached.tsx) 连接按钮。对照相邻按钮共享的边线和外侧圆角。
- [`button-group.vertical`](../src/component-examples/button-group-vertical.tsx) 垂直操作组。从上至下依次选择操作。
- [`button-group.icons`](../src/component-examples/button-group-icons.tsx) 带图标的组合。结合图标和文字识别同组操作。
- [`button-group.disabled`](../src/component-examples/button-group-disabled.tsx) 禁用项与正常Tab顺序。按 Tab 在可用按钮间移动，跳过禁用项。

### ACT-04 · 链接 / Link

表达可导航的目标地址和链接语义。

**设计与验收**

- 材质结构　正文内一笔蓝墨，保留可辨下划线。
- 状态与动作　悬停缩短线与字间距，焦点环只包链接。
- 中断与边界　移出回静态，保留原生导航与修饰键。

推荐先试 [链接示例](../src/component-examples/link-basic.tsx)。原生窗口内锚点导航，更新本地导航计数。

- `@ksf/sdk/link`。表达可导航的目标地址和链接语义。
- 应用负责业务命令回调、异步状态和内容。
- 接入前核对 保留原生a导航语义；应用路由可自行接入onClick。 在View或公共主题边界内使用，间距和业务回调由应用提供。
- 能力边界 保留原生a导航语义；应用路由可自行接入onClick。

- [`link.basic`](../src/component-examples/link-basic.tsx) 链接示例。原生窗口内锚点导航，更新本地导航计数。
- [`link.inline`](../src/component-examples/link-inline.tsx) 正文中的链接。从段落中找到可访问的链接。
- [`link.external`](../src/component-examples/link-external.tsx) 外部链接与安全属性。检查外部地址的打开方式和安全属性。
- [`link.icon`](../src/component-examples/link-icon.tsx) 链接与图标。观察图形与链接文字的点击范围。

### ACT-05 · 下拉菜单 / DropdownMenu

从触发器展开一组应用命令。

**设计与验收**

- 材质结构　瓷键下接悬浮纸页，分隔线避开图文。
- 状态与动作　入口转向，菜单从近边打开，键盘逐项定位。
- 中断与边界　Esc 合上回到入口，禁用项跳过。

推荐先试 [下拉菜单示例](../src/component-examples/dropdown-menu-basic.tsx)。仅修改窗口内示例状态；不保存业务数据或执行外部命令。

- `@ksf/sdk/dropdown-menu`。从触发器展开一组应用命令。
- 应用负责业务命令回调、异步状态和内容。
- 接入前核对 菜单项与子菜单使用统一窗口内底座，快捷键文字不等于注册命令。 菜单只挂到所属窗口overlayHost或自身应用范围，复用宿主弹层协调。 提供稳定且同级唯一的id；快捷键文字只显示，实际命令注册使用SDK原有能力。
- 能力边界 未提供受控open和拆分按钮；点击／悬停、方向、箭头、子菜单和keepOpen已覆盖。

- [`dropdown-menu.basic`](../src/component-examples/dropdown-menu-basic.tsx) 下拉菜单示例。仅修改窗口内示例状态；不保存业务数据或执行外部命令。
- [`dropdown-menu.states`](../src/component-examples/dropdown-menu-states.tsx) 变体、状态与键盘操作。真实操作与KSF公共接口。
- [`dropdown-menu.extra`](../src/component-examples/dropdown-menu-extra.tsx) 菜单图标与附加信息。展开菜单，对照命令与右侧提示。
- [`dropdown-menu.placements`](../src/component-examples/dropdown-menu-placements.tsx) 菜单弹出位置。观察面板边缘与触发按钮的对齐位置。
- [`dropdown-menu.arrow`](../src/component-examples/dropdown-menu-arrow.tsx) 带箭头菜单。查看箭头如何指向触发位置。
- [`dropdown-menu.hover`](../src/component-examples/dropdown-menu-hover.tsx) 悬停触发菜单。移入触发区，再将指针移动到菜单项。
- [`dropdown-menu.trigger-content`](../src/component-examples/dropdown-menu-trigger-content.tsx) 自定义触发内容。从自定义内容打开同一组命令。
- [`dropdown-menu.events`](../src/component-examples/dropdown-menu-events.tsx) 命令执行回调。选择命令，查看调用方收到的操作。
- [`dropdown-menu.split-button`](../src/component-examples/dropdown-menu-split-button.tsx) 主按钮与下拉操作组合。比较直接执行和展开备选命令。
- [`dropdown-menu.nested`](../src/component-examples/dropdown-menu-nested.tsx) 多级菜单。沿父项进入下一级，返回后重新选择。
- [`dropdown-menu.selection`](../src/component-examples/dropdown-menu-selection.tsx) 选择后保持菜单打开。连续选择多项，面板保持打开。
- [`dropdown-menu.loading`](../src/component-examples/dropdown-menu-loading.tsx) 加载触发按钮。等待时检查触发按钮是否还能操作。
- [`dropdown-menu.custom-panel`](../src/component-examples/dropdown-menu-custom-panel.tsx) 用Popover组合扩展操作面板。打开扩展面板，在其中操作其他控件。

### ACT-06 · 上下文菜单 / ContextMenu

为某个内容对象提供鼠标或键盘调用的相关命令。

**设计与验收**

- 材质结构　纸面靠近调用点，快捷键按列对齐。
- 状态与动作　右键或键盘唤起，到边缘调整方向。
- 中断与边界　外点关闭，键盘取消后回到原目标。

推荐先试 [上下文菜单示例](../src/component-examples/context-menu-basic.tsx)。仅修改窗口内示例状态；不保存业务数据或执行外部命令。

- `@ksf/sdk/context-menu`。为某个内容对象提供鼠标或键盘调用的相关命令。
- 应用负责业务命令回调、异步状态和内容。
- 接入前核对 右键、ContextMenu键或Shift+F10触发，菜单归所属应用窗口。 菜单只挂到所属窗口overlayHost或自身应用范围，复用宿主弹层协调。 提供稳定且同级唯一的id；快捷键文字只显示，实际命令注册使用SDK原有能力。
- 能力边界 右键、ContextMenu键或Shift+F10触发，菜单归所属应用窗口。

- [`context-menu.basic`](../src/component-examples/context-menu-basic.tsx) 上下文菜单示例。仅修改窗口内示例状态；不保存业务数据或执行外部命令。
- [`context-menu.states`](../src/component-examples/context-menu-states.tsx) 变体、状态与键盘操作。真实操作与KSF公共接口。
- [`context-menu.pointer`](../src/component-examples/context-menu-pointer.tsx) 鼠标右键位置。在不同位置右击，检查菜单与窗口边缘的距离。
- [`context-menu.keyboard`](../src/component-examples/context-menu-keyboard.tsx) 键盘打开与逐层关闭。用键盘打开菜单，按 Esc 逐层退出。
- [`context-menu.selection`](../src/component-examples/context-menu-selection.tsx) 划词后的上下文操作。选中文字后打开菜单，查看操作针对的内容。

### ACT-07 · 工具栏 / Toolbar

组织当前内容的按钮、分组及溢出操作。

**设计与验收**

- 材质结构　内容命令并排，高栏用无框上图下文。
- 状态与动作　按功能分组，窄窗把低频命令收进更多。
- 中断与边界　展开项沿用原状态，回宽后焦点不丢。

推荐先试 [工具栏示例](../src/component-examples/toolbar-basic.tsx)。仅修改窗口内示例状态；不保存业务数据或执行外部命令。

- `@ksf/sdk/toolbar`。组织当前内容的按钮、分组及溢出操作。
- 应用负责业务命令回调、异步状态和内容。
- 接入前核对 应用内部工具栏，按group分隔并按priority溢出到更多；宿主顶栏仍用WindowToolbar。 菜单只挂到所属窗口overlayHost或自身应用范围，复用宿主弹层协调。 提供稳定且同级唯一的id；快捷键文字只显示，实际命令注册使用SDK原有能力。
- 能力边界 应用内部工具栏，按group分隔并按priority溢出到更多；宿主顶栏仍用WindowToolbar。

- [`toolbar.basic`](../src/component-examples/toolbar-basic.tsx) 工具栏示例。仅修改窗口内示例状态；不保存业务数据或执行外部命令。
- [`toolbar.groups`](../src/component-examples/toolbar-groups.tsx) 分组与操作反馈。在不同分组中选择命令，核对反馈。
- [`toolbar.overflow`](../src/component-examples/toolbar-overflow.tsx) 按优先级收纳更多。缩小宽度，次要操作进入更多菜单。
- [`toolbar.failure`](../src/component-examples/toolbar-failure.tsx) 异步失败反馈。触发模拟错误，查看工具栏能否继续操作。
- [`kokonut.toolbar`](../src/component-examples/kokonut-toolbar.tsx) 在画布中移动工具条。在画布中移动工具条，长按进入子工具，试试靠边停放。
- [`kokonut.toolbar-states`](../src/component-examples/kokonut-toolbar-states.tsx) 工具受控与停靠。从左侧工具条切换工具，检查停靠位置。

### ACT-08 · 应用内菜单栏 / Menubar

组织常驻菜单与子菜单，支持菜单间的键盘切换。

**设计与验收**

- 材质结构　共用平面，展开项短暂陷入槽内。
- 状态与动作　方向键切换菜单，焦点与打开项同步。
- 中断与边界　退出子菜单回上级，最后回入口。

推荐先试 [应用内菜单栏示例](../src/component-examples/menubar-basic.tsx)。仅修改窗口内示例状态；不保存业务数据或执行外部命令。

- `@ksf/sdk/menubar`。组织常驻菜单与子菜单，支持菜单间的键盘切换。
- 应用负责业务命令回调、异步状态和内容。
- 接入前核对 只用于应用内部菜单，支持菜单间及子菜单键盘导航，不替代宿主/OS菜单。 菜单只挂到所属窗口overlayHost或自身应用范围，复用宿主弹层协调。 提供稳定且同级唯一的id；快捷键文字只显示，实际命令注册使用SDK原有能力。
- 能力边界 只用于应用内部菜单，支持菜单间及子菜单键盘导航，不替代宿主/OS菜单。

- [`menubar.basic`](../src/component-examples/menubar-basic.tsx) 应用内菜单栏示例。仅修改窗口内示例状态；不保存业务数据或执行外部命令。
- [`menubar.states`](../src/component-examples/menubar-states.tsx) 变体、状态与键盘操作。真实操作与KSF公共接口。
- [`menubar.icons`](../src/component-examples/menubar-icons.tsx) 带图标的内部菜单。从菜单图标识别窗口内命令。
- [`menubar.checks`](../src/component-examples/menubar-checks.tsx) 菜单项勾选与分隔。切换选项并观察当前勾选和分组。
- [`menubar.nested`](../src/component-examples/menubar-nested.tsx) 多级菜单与键盘切换。用方向键在菜单及子菜单间移动。

### ACT-09 · 悬浮操作按钮 / FloatButton

在应用内容区域固定放置常用操作。

**设计与验收**

- 材质结构　主键接触影明确，附属动作沿一轴展开。
- 状态与动作　点开时逐项让出操作间距，徽标随数据变化。
- 中断与边界　折叠后隐藏项退出键盘序列。

推荐先试 [按钮形态与反馈](../src/component-examples/float-button-basic.tsx)。圆形、方形、角标和语义色。

- `@ksf/sdk/float-button`。在应用内容区域固定放置常用操作。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供全局页面悬浮入口；拖动定位、进度环和多方向展开后续评估。

- [`float-button.basic`](../src/component-examples/float-button-basic.tsx) 按钮形态与反馈。圆形、方形、角标和语义色。
- [`float-button.states`](../src/component-examples/float-button-states.tsx) 分组与区域回顶。工具菜单和指定容器的回到顶部。
- [`float-button.floating`](../src/component-examples/float-button-floating.tsx) 所属窗口内悬浮。滚动正文，检查按钮以所属窗口为参照。
- [`float-button.shapes`](../src/component-examples/float-button-shapes.tsx) 圆形、方形与描述。比较按钮轮廓与文字提示。
- [`float-button.badge`](../src/component-examples/float-button-badge.tsx) 徽标与主题。核对主题切换后的角标读数。
- [`float-button.group`](../src/component-examples/float-button-group.tsx) 常用操作组。从同一组入口选择不同操作。
- [`float-button.menu`](../src/component-examples/float-button-menu.tsx) 菜单式展开与键盘操作。用键盘打开、选择和退出菜单。
- [`float-button.backtop`](../src/component-examples/float-button-backtop.tsx) 指定滚动容器回到顶部。滚动指定区域，再点击返回顶部。

### ACT-10 · 键帽命令按钮 / CommandButton

键帽随真实快捷键下沉，按钮与快捷键由所属窗口管理。

**设计与验收**

- 材质结构　整枚命令按钮凸起，内嵌快捷键名只留细边。
- 状态与动作　鼠标和键盘触发同一键程，松开弹回。
- 中断与边界　失焦清除按压，只在一次有效激活后执行。

推荐先试 [按下组合键](../src/component-examples/kokonut-command-button.tsx)。物理键帽与实际修饰键反馈；shortcutScope仅按钮或所属窗口，不监听整个页面。

- `@ksf/sdk/command-button`。固定来源结构、动效、自身交互与所属窗口内资源清理。
- 应用负责状态、数据、动作回调、路由、请求、账号和主题应用。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 业务执行、真实账户与订阅由应用负责；模块不连接外部服务。

- [`kokonut.command-button`](../src/component-examples/kokonut-command-button.tsx) 按下组合键。物理键帽与实际修饰键反馈；shortcutScope仅按钮或所属窗口，不监听整个页面。
- [`kokonut.command-button-states`](../src/component-examples/kokonut-command-button-states.tsx) 快捷键作用范围。把焦点移入和移出按钮，比较键盘命令的响应范围。

### ACT-11 · 径向菜单 / RadialMenu

径向菜单，参考Kokonut免费组件并沿KSF接口接入。

**设计与验收**

- 材质结构　中心锚点和等角分布的命令。
- 状态与动作　拖动方向决定候选扇区，回中心清空选择。
- 中断与边界　松开空区或取消不执行命令。

推荐先试 [沿方向选择命令](../src/component-examples/kokonut-marking-menu.tsx)。按住后划向目标，查看对应命令，再松开确认。

- `@ksf/sdk/radial-menu`。固定来源结构、动效、自身交互与所属窗口内资源清理。
- 应用负责状态、数据、动作回调、路由、请求、账号和主题应用。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 业务执行、真实账户与订阅由应用负责；模块不连接外部服务。

- [`kokonut.marking-menu`](../src/component-examples/kokonut-marking-menu.tsx) 沿方向选择命令。按住后划向目标，查看对应命令，再松开确认。
- [`kokonut.marking-menu-states`](../src/component-examples/kokonut-marking-menu-states.tsx) 停用与空菜单。打开菜单，核对没有可用命令时的反馈。

### ACT-12 · 撕纸操作组合 / TearAction

撕纸操作组合，参考Kokonut免费组件并沿KSF接口接入。

**设计与验收**

- 材质结构　切口、纸纤维与页底朝同一光源。
- 状态与动作　沿齿口分离，保留原来的撕裂和回收节奏。
- 中断与边界　中途终止不重复提交，静态模式直接展示结果。

推荐先试 [沿撕线拖过终点](../src/component-examples/kokonut-tear-button.tsx)。沿撕线拖过终点，松手过早将取消。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.tear-button`](../src/component-examples/kokonut-tear-button.tsx) 沿撕线拖过终点。沿撕线拖过终点，松手过早将取消。
- [`kokonut.tear-button-states`](../src/component-examples/kokonut-tear-button-states.tsx) 危险操作与停用。比较可用与停用的撕除入口，仅作本地演示。

### ACT-13 · 订阅铃铛按钮 / SubscribeButton

受控订阅状态、订阅数量及双摆铃铛反馈；实际订阅由应用处理。

**设计与验收**

- 材质结构　订阅操作有薄凸面，铃体与铃舌分层，计数平放。
- 状态与动作　切到订阅后以悬点为轴轻摆，铃舌稍迟停下。
- 中断与边界　反选清掉提示，最终状态由订阅值决定。

推荐先试 [切换订阅并查看计数](../src/component-examples/kokonut-bell-button.tsx)。恢复订阅bool和数量，双摆铃铛与锤碰撞；不再当作未读数清零。 仅模拟操作，不提交到外部服务。

- `@ksf/sdk/subscribe-button`。固定来源结构、动效、自身交互与所属窗口内资源清理。
- 应用负责状态、数据、动作回调、路由、请求、账号和主题应用。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 业务执行、真实账户与订阅由应用负责；模块不连接外部服务。

- [`kokonut.bell-button`](../src/component-examples/kokonut-bell-button.tsx) 切换订阅并查看计数。恢复订阅bool和数量，双摆铃铛与锤碰撞；不再当作未读数清零。 仅模拟操作，不提交到外部服务。
- [`kokonut.bell-button-states`](../src/component-examples/kokonut-bell-button-states.tsx) 保留订阅状态。试着订阅，当调用方拒绝更新时计数应保持原样。

### ACT-14 · 长按确认 / HoldButton

长按确认，参考Kokonut免费组件并沿KSF接口接入。

**设计与验收**

- 材质结构　长按键凸起，按住下沉，进度留在键内。
- 状态与动作　按住逐步填满，抵达阈值只确认一次。
- 中断与边界　提前释放、失焦或指针被取消时撤回进度。

推荐先试 [长按、取消与重置](../src/component-examples/kokonut-hold-button.tsx)。鼠标和键盘长按，提前释放取消，成功后由应用禁用并提供重置。

- `@ksf/sdk/motion-button`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.hold-button`](../src/component-examples/kokonut-hold-button.tsx) 长按、取消与重置。鼠标和键盘长按，提前释放取消，成功后由应用禁用并提供重置。

### ACT-15 · 按钮动效 / MotionButton

按钮动效，参考Kokonut免费组件并沿KSF接口接入。

**设计与验收**

- 材质结构　保留动作图形独有结构，按键底沿统一。
- 状态与动作　滑字、粒子或局部亮边只作用于当前命令。
- 中断与边界　退出恢复可读标签，减少动态时保留直接反馈。

推荐先试 [渐变材质](../src/component-examples/kokonut-gradient-button.tsx)。基础效果、点击反馈、禁用与加载。

- `@ksf/sdk/motion-button`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.gradient-button`](../src/component-examples/kokonut-gradient-button.tsx) 渐变材质。基础效果、点击反馈、禁用与加载。
- [`kokonut.attract-button`](../src/component-examples/kokonut-attract-button.tsx) 磁吸反馈。基础效果、点击反馈、禁用与加载。
- [`kokonut.particle-button`](../src/component-examples/kokonut-particle-button.tsx) 粒子点击。基础效果、点击反馈、禁用与加载。
- [`kokonut.slide-text-button`](../src/component-examples/kokonut-slide-text-button.tsx) 文字滑动。基础效果、点击反馈、禁用与加载。
- [`kokonut.particle-button-async`](../src/component-examples/kokonut-particle-button-async.tsx) 异步成功、失败与重试。Promise驱动等待、成功Canvas喷发、失败摇动与重试；本地计时，无真实保存。

### ACT-16 · 生成操作组合 / GenerateAction

KSF本地生成状态组合，演示异步进度；真实生成由应用接入。

**设计与验收**

- 材质结构　钴蓝发起键与生成中读数分层。
- 状态与动作　从发起过渡到执行，再交给实际结果。
- 中断与边界　失败还原输入，重试不叠加旧请求。

推荐先试 [生成中的按钮状态](../src/component-examples/generate-action-basic.tsx)。本地模拟生成进度；不与外部工具入口映射。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`generate-action.basic`](../src/component-examples/generate-action-basic.tsx) 生成中的按钮状态。本地模拟生成进度；不与外部工具入口映射。

### ACT-17 · 撤销操作组合 / UndoAction

撤销操作组合，参考Kokonut免费组件并沿KSF接口接入。

**设计与验收**

- 材质结构　归档键凸起，撤销倒计时与反馈平放。
- 状态与动作　动作后出现可操作的回退窗口，反向恢复原值。
- 中断与边界　过期或已撤销后不可再触发同一回退。

推荐先试 [执行一次操作](../src/component-examples/kokonut-undo-button.tsx)。执行一次操作，在提示结束前撤销。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.undo-button`](../src/component-examples/kokonut-undo-button.tsx) 执行一次操作。执行一次操作，在提示结束前撤销。
- [`kokonut.undo-button-states`](../src/component-examples/kokonut-undo-button-states.tsx) 等待撤销。点击撤销并观察请求次数，只有调用方能够确定操作结果。

### ACT-18 · 滑动确认 / SlideToConfirm

滑动确认，参考Kokonut免费组件并沿KSF接口接入。

**设计与验收**

- 材质结构　凹轨、凸起滑钮与终点刻纹。
- 状态与动作　滑钮推开文字和点阵，过阈值后松手才确认。
- 中断与边界　未达阈值、取消或失焦时回弹，保留键盘入口。

推荐先试 [确认与撤销](../src/component-examples/slide-to-confirm-refraction.tsx)。到右端先别松手，拉回取消。确认后可再次点击撤销。

- `@ksf/sdk/motion-button`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.slide-to-confirm`](../src/component-examples/kokonut-slide-to-confirm.tsx) 滑动确认与键盘替代。完成、未完成复位、键盘确认及禁用。
- [`slide-to-confirm.refraction`](../src/component-examples/slide-to-confirm-refraction.tsx) 确认与撤销。到右端先别松手，拉回取消。确认后可再次点击撤销。

### ACT-19 · 收藏操作组合 / SaveAction

收藏到集合、移动收藏位置并新建集合。

**设计与验收**

- 材质结构　独立收藏键微凸，图标填充表达状态。
- 状态与动作　点击后图形聚合并轻微回落，计数只改变化位。
- 中断与边界　快速切换以最新状态为准，保存失败回滚。

推荐先试 [收藏、切换集合与新建集合](../src/component-examples/kokonut-save-button.tsx)。收藏条目后切换集合，试着新建收藏位置。 仅使用本地数据，不发送请求。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.save-button`](../src/component-examples/kokonut-save-button.tsx) 收藏、切换集合与新建集合。收藏条目后切换集合，试着新建收藏位置。 仅使用本地数据，不发送请求。

### ACT-20 · 购物车操作组合 / CartAction

购物车操作组合，参考Kokonut免费组件并沿KSF接口接入。

**设计与验收**

- 材质结构　添加与加减键凸起，数量和金额平放。
- 状态与动作　添加动作指向目标，数量反馈紧接结果。
- 中断与边界　超量或失败保留有效数量，避免重复添加。

推荐先试 [购物车步进与数量上限](../src/component-examples/kokonut-cart-button.tsx)。加入、移除、连续按住、加速步进、上限与焦点恢复；只操作本地数量。 仅模拟操作，不提交到外部服务。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.cart-button`](../src/component-examples/kokonut-cart-button.tsx) 购物车步进与数量上限。加入、移除、连续按住、加速步进、上限与焦点恢复；只操作本地数量。 仅模拟操作，不提交到外部服务。

### ACT-21 · 主题切换按钮 / ThemeToggle

以太阳与月亮图形形变发出浅深主题切换意图，主题状态由应用控制。

**设计与验收**

- 材质结构　凹槽和昼夜瓷块共用点纹轨道。
- 状态与动作　日光版的太阳和月牙经双环重排，拖动同步光色与反光。
- 中断与边界　反向从当前粒子位置折返，Esc 回原主题，紧凑版保持短行程。

推荐先试 [太阳／月亮主题切换](../src/component-examples/kokonut-switch-button.tsx)。按住滑钮慢慢拖到中间，看日月点阵排成双环。松手切换示例明暗，按 Esc 取消拖动。

- `@ksf/sdk/theme-toggle`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.switch-button`](../src/component-examples/kokonut-switch-button.tsx) 太阳／月亮主题切换。按住滑钮慢慢拖到中间，看日月点阵排成双环。松手切换示例明暗，按 Esc 取消拖动。

### ACT-22 · 外部工具入口组合 / ExternalToolAction

外部编辑工具入口；目的地与打开方式由应用负责。

**设计与验收**

- 材质结构　工具本身的标志与入口说明分离。
- 状态与动作　悬停只回应即将打开的工具，标明外部去向。
- 中断与边界　取消不启动，失效时保留入口说明。

推荐先试 [触发外部工具的模拟请求](../src/component-examples/kokonut-v0-button.tsx)。触发外部工具的模拟请求，检查等待与结果。 仅使用本地数据，不发送请求。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.v0-button`](../src/component-examples/kokonut-v0-button.tsx) 触发外部工具的模拟请求。触发外部工具的模拟请求，检查等待与结果。 仅使用本地数据，不发送请求。
- [`kokonut.v0-button-states`](../src/component-examples/kokonut-v0-button-states.tsx) 禁用状态。检查停用状态下外部操作无法执行。

### ACT-23 · Agent召唤 / AgentSummonButton

召唤Agent并携带开发者定义的上下文，提供五档尺寸及可恢复交接。

**设计与验收**

- 材质结构　助手标识与命令名共用一个热区。
- 状态与动作　激活显示启动反馈，焦点进入目标会话。
- 中断与边界　宿主不可用要有解释，启动期间阻止重复开窗。

推荐先试 [对象旁的上下文聊天入口](../src/component-examples/codex-chat-basic.tsx)。本地内存模拟，使用真实公共组件与控制器；不调用宿主服务、不创建真实聊天、不启动外部应用。

- `@ksf/sdk/codex-chat-button`。Framer AI三颗星芒、黑底紫色点亮、五档尺寸、纯图标/带文字、触屏区域及说明；中央星芒仅在真实等待期间交错闪烁。 SDK控制器持有原请求保存、重复点击保护、操作对账和打开已有聊天。
- 应用负责业务上下文、标题和首句、对象定位、保存前置检查及稳定存储键。 通过已授权的后端桥连接Core；关闭时调用flush，卸载dispose。
- 接入前核对 在View或公共主题边界内使用；真实应用声明codex-conversations权限并通过后端公共SDK客户端接入。 由开发者提供稳定的contextKey、storageKey、业务上下文摘要和prepare；创建请求持久化成功后才派发。 实例与应用身份由宿主提供，storageKey还应包含稳定窗口及对象标识；原请求版本不可换键丢弃。 控制器可从@ksf/sdk/codex-chat-controller独立引入，不要求加载完整应用SDK或其他可选UI。

- [`codex-chat.basic`](../src/component-examples/codex-chat-basic.tsx) 对象旁的上下文聊天入口。本地内存模拟，使用真实公共组件与控制器；不调用宿主服务、不创建真实聊天、不启动外部应用。
- [`codex-chat.sizes`](../src/component-examples/codex-chat-sizes.tsx) XXS/XS/S/M/L五档尺寸。本地内存模拟，使用真实公共组件与控制器；不调用宿主服务、不创建真实聊天、不启动外部应用。
- [`codex-chat.labels`](../src/component-examples/codex-chat-labels.tsx) 纯图标与图标加文字。本地内存模拟，使用真实公共组件与控制器；不调用宿主服务、不创建真实聊天、不启动外部应用。
- [`codex-chat.states`](../src/component-examples/codex-chat-states.tsx) 创建、失败、未知结果与禁用。本地内存模拟，使用真实公共组件与控制器；不调用宿主服务、不创建真实聊天、不启动外部应用。
- [`codex-chat.touch`](../src/component-examples/codex-chat-touch.tsx) 图形与触屏点击区域分离。本地内存模拟，使用真实公共组件与控制器；不调用宿主服务、不创建真实聊天、不启动外部应用。

## AI 交互与应用

提示、输入、执行与结果分开。正文适于连续阅读，工具调用和来源可展开。流式更新禁止抢走人工输入或反复读出整段，终止和重试尊重真实执行状态。

### INP-20 · 行内补全 / InlineSuggestions

在输入中预览应用提供的补全文本，并由用户明确接受。

**设计与验收**

- 材质结构　建议用较淡的同字阶墨色，与已输入字符对齐。
- 状态与动作　输入后候选贴近光标，接受后转为正文。
- 中断与边界　继续输入或取消清除旧候选，组合输入期间不抢按键。

推荐先试 [按 Tab 接受整段建议](../src/component-examples/kokonut-ai-autocomplete.tsx)。AutocompleteInput保留多行镜像补全、逐词接受与触控栏；InlineSuggestions保留单行。

- `@ksf/sdk/inline-suggestions`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不执行真实业务、模型、录音或权限操作。 原版自动演示由展示层本地模拟，运行状态通过KSF接口传入。

- [`kokonut.ai-autocomplete`](../src/component-examples/kokonut-ai-autocomplete.tsx) 按 Tab 接受整段建议。AutocompleteInput保留多行镜像补全、逐词接受与触控栏；InlineSuggestions保留单行。
- [`kokonut.ai-autocomplete-states`](../src/component-examples/kokonut-ai-autocomplete-states.tsx) 等待与拒绝建议。检查待返回、调用方拒绝和停用时的建议文本。

### INP-31 · AI输入器 / AIPrompt

组织多行提示输入、附件、模型选择与发送、停止反馈。

**设计与验收**

- 材质结构　输入与模式值有浅内沿，附件和发送键凸起。
- 状态与动作　附件从可见来源飞入，模型切换只动模型位，生成时变为停止。
- 中断与边界　取消飞行清掉临时副本，保留草稿与所引项目，失败可重试。

推荐先试 [生成与中止](../src/component-examples/ai-prompt-refraction.tsx)。挂接项目，切换模型，发送后可中止。仅本地模拟。

- `@ksf/sdk/ai-prompt`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.ai-prompt`](../src/component-examples/kokonut-ai-prompt.tsx) 附件、模型、命令与发送停止。添加模拟附件，选择模型后发送，尝试停止或模拟失败再重试。不会读取文件或调用模型。
- [`kokonut.ai-prompt-states`](../src/component-examples/kokonut-ai-prompt-states.tsx) 停用输入。检查说明文字能否阅读，尝试输入或发送。此例不发请求。
- [`ai-prompt.refraction`](../src/component-examples/ai-prompt-refraction.tsx) 生成与中止。挂接项目，切换模型，发送后可中止。仅本地模拟。

### INP-33 · 语音输入状态 / VoiceInput

展示录制、就绪、播放、丢弃和发送等语音交互状态。

**设计与验收**

- 材质结构　麦克风启动键微凸，波形与计时平放。
- 状态与动作　等待、录入和结束依次显示，输入强弱对应振幅。
- 中断与边界　取消录入停止波形，权限缺失有文字解释。

推荐先试 [开始模拟录音](../src/component-examples/kokonut-ai-voice.tsx)。图标形变、48列波形与审听操作；状态、样本、时长和播放位置由应用提供。

- `@ksf/sdk/voice-input`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不执行真实业务、模型、录音或权限操作。 原版自动演示由展示层本地模拟，运行状态通过KSF接口传入。

- [`kokonut.ai-voice`](../src/component-examples/kokonut-ai-voice.tsx) 开始模拟录音。图标形变、48列波形与审听操作；状态、样本、时长和播放位置由应用提供。
- [`kokonut.ai-voice-states`](../src/component-examples/kokonut-ai-voice-states.tsx) 停用与就绪波形。比较不能开始录音的入口和已就绪的样本，不访问麦克风。

### INP-37 · 模型选择 / ModelSelector

选择应用提供的模型及其支持的推理强度。

**设计与验收**

- 材质结构　模型和思考档位共用浅槽，候选列表浮出。
- 状态与动作　展开列出当前模型与可用替代项，确认后原位变更。
- 中断与边界　取消保持原模型，不改变编辑区内容。

推荐先试 [模型与推理强度](../src/component-examples/kokonut-ai-model-selector.tsx)。从示例模型中选择一项，调整可用的推理强度。不会发起请求。

- `@ksf/sdk/model-selector`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不执行真实业务、模型、录音或权限操作。 原版自动演示由展示层本地模拟，运行状态通过KSF接口传入。

- [`kokonut.ai-model-selector`](../src/component-examples/kokonut-ai-model-selector.tsx) 模型与推理强度。从示例模型中选择一项，调整可用的推理强度。不会发起请求。
- [`kokonut.ai-model-selector-states`](../src/component-examples/kokonut-ai-model-selector-states.tsx) 保留模型与空列表。尝试切换模型，核对调用方保留的原值。

### INP-40 · 预约流程组合 / ScheduleFlow

预约流程组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　日期和时段分两层摆放，确认卡沿用纸面。
- 状态与动作　选择时段后预览日期、时区和对象，再明确确认。
- 中断与边界　上一步保留条件，时段失效可重新选择。

推荐先试 [选择时间并确认](../src/component-examples/kokonut-ai-schedule.tsx)。选择时间并确认，检查本地预约结果。 仅使用本地数据，不发送请求。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 仅提供组合展示；真实业务服务、权限、请求与持久数据由应用接入。

- [`kokonut.ai-schedule`](../src/component-examples/kokonut-ai-schedule.tsx) 选择时间并确认。选择时间并确认，检查本地预约结果。 仅使用本地数据，不发送请求。
- [`kokonut.ai-schedule-states`](../src/component-examples/kokonut-ai-schedule-states.tsx) 失败保留或受控终态。模拟预约失败，查看原时段与重试入口。

### DSP-23 · 来源引用 / Citation

以内联标记展开来源信息、摘录及打开来源的入口。

**设计与验收**

- 材质结构　正文旁是紧凑脚注，详情在独立纸片上。
- 状态与动作　悬停或聚焦定位引文，来源次序与正文一致。
- 中断与边界　离开后关闭说明，保留原文阅读位置。

推荐先试 [查阅引用](../src/component-examples/kokonut-ai-citations.tsx)。选择引用编号，核对相应资料和摘录。

- `@ksf/sdk/citation`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不执行真实业务、模型、录音或权限操作。 原版自动演示由展示层本地模拟，运行状态通过KSF接口传入。

- [`kokonut.ai-citations`](../src/component-examples/kokonut-ai-citations.tsx) 查阅引用。选择引用编号，核对相应资料和摘录。
- [`kokonut.ai-citations-states`](../src/component-examples/kokonut-ai-citations-states.tsx) 引用入口。通过引用标记定位调用方提供的内容。

### DSP-42 · 词元候选 / TokenAlternatives

展示词元的候选文本与应用提供的概率信息。

**设计与验收**

- 材质结构　目标词有可辨底纹，替换选项并列。
- 状态与动作　选中词后预览局部替换，周围文字保留。
- 中断与边界　取消时还原原句，禁止整段重新闪现。

推荐先试 [选择词元](../src/component-examples/kokonut-ai-token-alternatives.tsx)。连续词段、概率热度、候选列表和修改回退；当前选择受控，不调用模型。

- `@ksf/sdk/token-alternatives`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不执行真实业务、模型、录音或权限操作。 原版自动演示由展示层本地模拟，运行状态通过KSF接口传入。

- [`kokonut.ai-token-alternatives`](../src/component-examples/kokonut-ai-token-alternatives.tsx) 选择词元。连续词段、概率热度、候选列表和修改回退；当前选择受控，不调用模型。
- [`kokonut.ai-token-alternatives-states`](../src/component-examples/kokonut-ai-token-alternatives-states.tsx) 保留原词与无候选。选择替代词后，调用方可保留原词。对照无候选的状态。

### DSP-44 · 发送前隐私处理 / Redaction

识别敏感信息、选择遮蔽并预览脱敏后的发送内容。

**设计与验收**

- 材质结构　可写消息区内凹，遮蔽片与原文同面，发送键凸起。
- 状态与动作　识别到的片段逐一标记，确认后才交给发送。
- 中断与边界　返回编辑不丢原文，遮蔽预览不自动外发。

推荐先试 [发送前遮蔽、保留与模型视图](../src/component-examples/kokonut-ai-redact.tsx)。遮蔽敏感片段，切到模型视图核对将发送的内容。

- `@ksf/sdk/redaction`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不自动读取联系人、请求模型或向外发送原文。

- [`kokonut.ai-redact`](../src/component-examples/kokonut-ai-redact.tsx) 发送前遮蔽、保留与模型视图。遮蔽敏感片段，切到模型视图核对将发送的内容。
- [`kokonut.ai-redact-states`](../src/component-examples/kokonut-ai-redact-states.tsx) 发送失败保留草稿。模拟发送失败，检查已标记的片段和原始草稿。

### DSP-45 · 记忆列表 / MemoryList

按范围查看和管理应用提供的记忆条目。

**设计与验收**

- 材质结构　条目、来源和行内操作分栏，正文优先。
- 状态与动作　编辑仅替换当前行，删除后邻项补位。
- 中断与边界　取消复原内容，失败回到可修订状态。

推荐先试 [维护助理记忆](../src/component-examples/kokonut-ai-memory.tsx)。输入新的居住地，查看旧记忆如何被替换。移除后可以撤销。仅在本页模拟回复和保存。

- `@ksf/sdk/memory-list`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不执行真实业务、模型、录音或权限操作。 原版自动演示由展示层本地模拟，运行状态通过KSF接口传入。

- [`kokonut.ai-memory`](../src/component-examples/kokonut-ai-memory.tsx) 维护助理记忆。输入新的居住地，查看旧记忆如何被替换。移除后可以撤销。仅在本页模拟回复和保存。
- [`kokonut.ai-memory-states`](../src/component-examples/kokonut-ai-memory-states.tsx) 空记忆与失败反馈。对照没有记录和未能保存时的提示，仅使用演示数据。
- [`kokonut.ai-memory-waiting`](../src/component-examples/kokonut-ai-memory-waiting.tsx) 持续思考与手动完成。手动结束或重新开始思考，分别查看等待与回复完成状态。

### DSP-43 · 附件阅读组合 / AttachmentReading

附件阅读组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　文件签、阅读面和进度分开。
- 状态与动作　添加后按解析阶段推进，再显示对应摘要。
- 中断与边界　中止保留已读部分，失败项能单独处理。

推荐先试 [观察模拟附件从等待到读取结束的进度](../src/component-examples/kokonut-ai-attachment.tsx)。观察模拟附件从等待到读取结束的进度。 仅使用本地数据，不发送请求。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 仅提供组合展示；真实业务服务、权限、请求与持久数据由应用接入。

- [`kokonut.ai-attachment`](../src/component-examples/kokonut-ai-attachment.tsx) 观察模拟附件从等待到读取结束的进度。观察模拟附件从等待到读取结束的进度。 仅使用本地数据，不发送请求。
- [`kokonut.ai-attachment-states`](../src/component-examples/kokonut-ai-attachment-states.tsx) 失败保留或受控终态。检查模拟附件读取失败时的提示与替代动作。
- [`kokonut.ai-attachment-phases`](../src/component-examples/kokonut-ai-attachment-phases.tsx) 受控阶段与持续等待。由应用选择上传、读取、运行、失败或转人工的等待/完成阶段。 仅模拟操作，不提交到外部服务。

### FDB-10 · 执行活动 / AgentActivity

按步骤展示执行状态、进度、记录及失败重试入口。

**设计与验收**

- 材质结构　状态灯与执行摘要共用一行，详情向下展开。
- 状态与动作　执行中当前行回应，完成变为稳定结果。
- 中断与边界　取消或报错停止等待，展开记录仍可读。

推荐先试 [步骤、耗时与完成摘要](../src/component-examples/kokonut-ai-loading.tsx)。受控状态、常用操作与失败/空内容边界；仅使用本地演示数据。

- `@ksf/sdk/agent-activity`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.ai-loading`](../src/component-examples/kokonut-ai-loading.tsx) 步骤、耗时与完成摘要。受控状态、常用操作与失败/空内容边界；仅使用本地演示数据。
- [`kokonut.ai-loading-states`](../src/component-examples/kokonut-ai-loading-states.tsx) 等待与取消。区分仍在等待和已经取消的任务。

### FDB-11 · 上下文用量 / ContextMeter

展示上下文容量、组成及应用提供的压缩入口。

**设计与验收**

- 材质结构　紧凑计量环与等宽读数，明细在气泡中。
- 状态与动作　真实占比改变环长，展开显示各来源用量。
- 中断与边界　关闭明细保留当前值，未知总量不伪造百分比。

推荐先试 [对照已用量和当前上下文余量](../src/component-examples/kokonut-ai-context-meter.tsx)。像素遮罩、容量组成与压缩入口；不自行估算模型用量或压缩内容。

- `@ksf/sdk/context-meter`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不执行真实业务、模型、录音或权限操作。 原版自动演示由展示层本地模拟，运行状态通过KSF接口传入。

- [`kokonut.ai-context-meter`](../src/component-examples/kokonut-ai-context-meter.tsx) 对照已用量和当前上下文余量。像素遮罩、容量组成与压缩入口；不自行估算模型用量或压缩内容。
- [`kokonut.ai-context-meter-states`](../src/component-examples/kokonut-ai-context-meter-states.tsx) 缺少容量与数据异常。核对容量为空或已用量不一致时的读数。

### NAV-11 · 工具审批 / ToolApproval

展示待确认的工具操作、参数和允许或拒绝决定。

**设计与验收**

- 材质结构　纸面边界围住参数和动作，危险操作有独立语义。
- 状态与动作　展开核对参数，允许与拒绝分别进入终态。
- 中断与边界　关闭不视为同意，提交后锁定重复审批。

推荐先试 [检查参数后允许或拒绝模拟请求](../src/component-examples/kokonut-ai-tool-approval.tsx)。审批卡、900ms危险长按、记住意图和执行轨迹；没有自动批准或真实权限变更。 仅模拟操作，不提交到外部服务。

- `@ksf/sdk/tool-approval`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不执行真实业务、模型、录音或权限操作。 原版自动演示由展示层本地模拟，运行状态通过KSF接口传入。

- [`kokonut.ai-tool-approval`](../src/component-examples/kokonut-ai-tool-approval.tsx) 检查参数后允许或拒绝模拟请求。审批卡、900ms危险长按、记住意图和执行轨迹；没有自动批准或真实权限变更。 仅模拟操作，不提交到外部服务。
- [`kokonut.ai-tool-approval-states`](../src/component-examples/kokonut-ai-tool-approval-states.tsx) 等待审批。核对可处理的请求和暂不可操作的请求，示例不执行工具。

### NAV-14 · 对话结算组合 / CheckoutFlow

对话结算组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　费用与数量平放，加减和支付键凸起。
- 状态与动作　确认前核对明细，提交后切换支付结果。
- 中断与边界　拒绝或失败保留金额和订单标识，防止二次支付。

推荐先试 [检查金额并完成一次本地结算演示](../src/component-examples/kokonut-ai-checkout.tsx)。检查金额并完成一次本地结算演示。 仅使用本地数据，不发送请求。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 仅提供组合展示；真实业务服务、权限、请求与持久数据由应用接入。

- [`kokonut.ai-checkout`](../src/component-examples/kokonut-ai-checkout.tsx) 检查金额并完成一次本地结算演示。检查金额并完成一次本地结算演示。 仅使用本地数据，不发送请求。
- [`kokonut.ai-checkout-states`](../src/component-examples/kokonut-ai-checkout-states.tsx) 失败保留或受控终态。模拟结算被拒绝，核对订单内容再重试。

### NAV-15 · 应用连接组合 / ConnectionFlow

应用连接组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　两端应用标识和权限摘要形成一组。
- 状态与动作　待连接、授权中和已连接分别标明。
- 中断与边界　取消授权停在未连接，失败不展示成功标记。

推荐先试 [选择连接对象](../src/component-examples/kokonut-ai-connect.tsx)。选择连接对象，查看等待与连接结果。 仅使用本地数据，不发送请求。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 仅提供组合展示；真实业务服务、权限、请求与持久数据由应用接入。

- [`kokonut.ai-connect`](../src/component-examples/kokonut-ai-connect.tsx) 选择连接对象。选择连接对象，查看等待与连接结果。 仅使用本地数据，不发送请求。
- [`kokonut.ai-connect-states`](../src/component-examples/kokonut-ai-connect-states.tsx) 失败保留或受控终态。模拟连接失败，保留选择后尝试恢复。

### NAV-16 · 邮件发送组合 / MessageSendFlow

邮件发送组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　收件人标签、主题、正文置于同一纸面。
- 状态与动作　确认对象后发起，提交中显示进行状态。
- 中断与边界　退出编辑保留草稿，失败允许修改和重发。

推荐先试 [发送一条模拟消息](../src/component-examples/kokonut-ai-send.tsx)。发送一条模拟消息，观察回执状态。 仅使用本地数据，不发送请求。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 仅提供组合展示；真实业务服务、权限、请求与持久数据由应用接入。

- [`kokonut.ai-send`](../src/component-examples/kokonut-ai-send.tsx) 发送一条模拟消息。发送一条模拟消息，观察回执状态。 仅使用本地数据，不发送请求。
- [`kokonut.ai-send-states`](../src/component-examples/kokonut-ai-send-states.tsx) 失败保留或受控终态。模拟发送失败，检查原草稿能否继续编辑。

### NAV-17 · 代码运行组合 / CodeRunFlow

代码运行组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　等宽代码与输出分层，行号位置固定。
- 状态与动作　运行中的行和结果区分别回应执行阶段。
- 中断与边界　停止后留存已有输出，不自动重跑。

推荐先试 [查看模拟执行输出](../src/component-examples/kokonut-ai-code-run.tsx)。查看模拟执行输出，示例不会运行输入的代码。 仅使用本地数据，不发送请求。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 仅提供组合展示；真实业务服务、权限、请求与持久数据由应用接入。

- [`kokonut.ai-code-run`](../src/component-examples/kokonut-ai-code-run.tsx) 查看模拟执行输出。查看模拟执行输出，示例不会运行输入的代码。 仅使用本地数据，不发送请求。
- [`kokonut.ai-code-run-states`](../src/component-examples/kokonut-ai-code-run-states.tsx) 失败保留或受控终态。对照模拟运行错误与输出，代码不会真实执行。
- [`kokonut.ai-code-run-phases`](../src/component-examples/kokonut-ai-code-run-phases.tsx) 受控阶段与持续等待。由应用选择上传、读取、运行、失败或转人工的等待/完成阶段。 仅模拟操作，不提交到外部服务。

### NAV-18 · 订单状态组合 / OrderStatus

订单状态组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　订单摘要与进展路径分开，时间对齐。
- 状态与动作　只推进已到达的节点，当前节点展开详情。
- 中断与边界　状态退回同步撤回后续标记，历史保持可读。

推荐先试 [沿订单时间线核对当前阶段和下一步](../src/component-examples/kokonut-ai-order-status.tsx)。沿订单时间线核对当前阶段和下一步。 仅使用本地数据，不发送请求。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 仅提供组合展示；真实业务服务、权限、请求与持久数据由应用接入。

- [`kokonut.ai-order-status`](../src/component-examples/kokonut-ai-order-status.tsx) 沿订单时间线核对当前阶段和下一步。沿订单时间线核对当前阶段和下一步。 仅使用本地数据，不发送请求。
- [`kokonut.ai-order-status-states`](../src/component-examples/kokonut-ai-order-status-states.tsx) 失败保留或受控终态。查看延误后的预计时间和配送状态。

### NAV-19 · 人工转交组合 / HandoffFlow

人工转交组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　转交摘要、接收方和上下文引用放在同一页。
- 状态与动作　确认后由排队进入接管，沿用会话上下文。
- 中断与边界　未接管时保留返回路径，不虚构接收结果。

推荐先试 [发起模拟交接](../src/component-examples/kokonut-ai-handoff.tsx)。发起模拟交接，核对接收方和处理状态。 仅使用本地数据，不发送请求。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 仅提供组合展示；真实业务服务、权限、请求与持久数据由应用接入。

- [`kokonut.ai-handoff`](../src/component-examples/kokonut-ai-handoff.tsx) 发起模拟交接。发起模拟交接，核对接收方和处理状态。 仅使用本地数据，不发送请求。
- [`kokonut.ai-handoff-states`](../src/component-examples/kokonut-ai-handoff-states.tsx) 失败保留或受控终态。查看模拟交接完成后参与者的状态。
- [`kokonut.ai-handoff-phases`](../src/component-examples/kokonut-ai-handoff-phases.tsx) 受控阶段与持续等待。由应用选择上传、读取、运行、失败或转人工的等待/完成阶段。 仅模拟操作，不提交到外部服务。

### NAV-20 · 会话分支 / ConversationBranches

选择有父子关系的会话分支并查看摘要。

**设计与验收**

- 材质结构　分支轨道贴近原消息，当前支有清楚的索引。
- 状态与动作　切换时只替换分叉后的内容。
- 中断与边界　切回保留每支上下文和焦点来源。

推荐先试 [在不同回复分支之间往返](../src/component-examples/kokonut-ai-branches.tsx)。会话消息、分支轨道、版本切换和编辑意图；所有消息与请求由应用控制。

- `@ksf/sdk/conversation-branches`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不执行真实业务、模型、录音或权限操作。 原版自动演示由展示层本地模拟，运行状态通过KSF接口传入。

- [`kokonut.ai-branches`](../src/component-examples/kokonut-ai-branches.tsx) 在不同回复分支之间往返。会话消息、分支轨道、版本切换和编辑意图；所有消息与请求由应用控制。
- [`kokonut.ai-branches-states`](../src/component-examples/kokonut-ai-branches-states.tsx) 空会话与循环引用。对照没有分支的会话和含循环关系的目录。

### NAV-21 · 执行通道 / AgentLanes

并列查看多条执行通道的状态、步骤与输出。

**设计与验收**

- 材质结构　时间共轴，通道分行，等待段用浅底。
- 状态与动作　执行条按起止时间变化，同步更新相关状态。
- 中断与边界　停止后固定最终位置，不留待执行动效。

推荐先试 [并行步骤、连接线与时间轴](../src/component-examples/kokonut-ai-agent-lanes.tsx)。受控状态、常用操作与失败/空内容边界；仅使用本地演示数据。

- `@ksf/sdk/agent-lanes`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.ai-agent-lanes`](../src/component-examples/kokonut-ai-agent-lanes.tsx) 并行步骤、连接线与时间轴。受控状态、常用操作与失败/空内容边界；仅使用本地演示数据。
- [`kokonut.ai-agent-lanes-states`](../src/component-examples/kokonut-ai-agent-lanes-states.tsx) 空通道与开放步骤。受控状态、常用操作与失败/空内容边界；仅使用本地演示数据。

### NAV-22 · 消息队列 / MessageQueue

展示待发送消息，支持明确的重排、编辑、移除和重试意图。

**设计与验收**

- 材质结构　队列摘要平铺，追加输入区下凹，拖动抓手独立。
- 状态与动作　移动时空出落点，只让受影响的行重排。
- 中断与边界　取消拖动还原队列，发送中的条目保护顺序。

推荐先试 [发送队列](../src/component-examples/kokonut-ai-message-queue.tsx)。编辑队列中的消息，查看等待顺序。只操作本地数据。

- `@ksf/sdk/message-queue`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不执行真实业务、模型、录音或权限操作。 原版自动演示由展示层本地模拟，运行状态通过KSF接口传入。

- [`kokonut.ai-message-queue`](../src/component-examples/kokonut-ai-message-queue.tsx) 发送队列。编辑队列中的消息，查看等待顺序。只操作本地数据。
- [`kokonut.ai-message-queue-states`](../src/component-examples/kokonut-ai-message-queue-states.tsx) 失败后暂停。检查失败后仍在队列中的条目，恢复由应用控制。
- [`kokonut.ai-message-queue-waiting`](../src/component-examples/kokonut-ai-message-queue-waiting.tsx) 任务等待、完成与再次运行。任务保持等待直到手动完成，也可以停止并重新运行。

### DSP-20 · 差异审阅 / DiffViewer

按文件对比文本行变化，表达接受、拒绝与撤销决定。

**设计与验收**

- 材质结构　等宽行与增删底纹并用，保留行号和符号。
- 状态与动作　逐段切换审阅结果，未改动行保持原位。
- 中断与边界　撤回决策不丢当前阅读锚点。

推荐先试 [对照删除和新增内容](../src/component-examples/kokonut-ai-diff-review.tsx)。文件总览、增删统计、批量决定与折叠差异；决定受控，不写文件。

- `@ksf/sdk/diff-viewer`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不执行真实业务、模型、录音或权限操作。 原版自动演示由展示层本地模拟，运行状态通过KSF接口传入。

- [`kokonut.ai-diff-review`](../src/component-examples/kokonut-ai-diff-review.tsx) 对照删除和新增内容。文件总览、增删统计、批量决定与折叠差异；决定受控，不写文件。
- [`kokonut.ai-diff-review-states`](../src/component-examples/kokonut-ai-diff-review-states.tsx) 空改动和显示上限。对照接收中、空内容和超出显示上限时的提示。

### AI-01 · AI 文字加载 / AITextLoading

逐字亮度波与模糊切换展示可控的AI处理文字。

**设计与验收**

- 材质结构　活动光限于等待文案内部。
- 状态与动作　仅在生成等待时循环，完成后换成正文。
- 中断与边界　取消后停止扫光，低动态保留状态文字。

推荐先试 [逐字亮度波与状态切换](../src/component-examples/kokonut-ai-text-loading.tsx)。逐字淡入与模糊、亮度波、经过时间及暂停。

- `@ksf/sdk/ai-text-loading`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.ai-text-loading`](../src/component-examples/kokonut-ai-text-loading.tsx) 逐字亮度波与状态切换。逐字淡入与模糊、亮度波、经过时间及暂停。

### AI-02 · AI 工具调用 / ToolCalls

展示独立工具调用的收折、参数、结果和失败状态。

**设计与验收**

- 材质结构　工具名、阶段和输出有清晰层次。
- 状态与动作　参数展开后可核对，执行进度随阶段改变。
- 中断与边界　失败保留原因，重试不复用过期成功状态。

推荐先试 [调用折叠、参数与失败重试](../src/component-examples/kokonut-ai-tool-calls.tsx)。展开调用记录查看参数，失败后重试。 仅使用本地数据，不发送请求。

- `@ksf/sdk/tool-calls`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.ai-tool-calls`](../src/component-examples/kokonut-ai-tool-calls.tsx) 调用折叠、参数与失败重试。展开调用记录查看参数，失败后重试。 仅使用本地数据，不发送请求。

### AI-03 · AI搜索输入 / AISearch

AI搜索输入；沿固定免费原版保留布局、层次和主要交互，业务执行由应用接入。

**设计与验收**

- 材质结构　内槽搜索座与独立提交键，候选贴近输入。
- 状态与动作　组合完成后查询，候选强调命中词。
- 中断与边界　清空或取消关闭候选，过期结果不覆盖新输入。

推荐先试 [工具与资料来源](../src/component-examples/kokonut-ai-input-search.tsx)。选择检索方式，查看本地模拟资料和进度。可以停止或重试，不联网或执行代码。

- `@ksf/sdk/ai-search`。固定来源布局、动画及所属窗口内交互。
- 应用负责业务数据、请求、权限和实际执行；示例仅使用模拟状态。
- 接入前核对 通过View继承KSF主题；仅按需导入。 示例内操作使用本地模拟，真实服务由应用接入。
- 能力边界 不执行真实业务服务或持久化。

- [`kokonut.ai-input-search`](../src/component-examples/kokonut-ai-input-search.tsx) 工具与资料来源。选择检索方式，查看本地模拟资料和进度。可以停止或重试，不联网或执行代码。

### AI-04 · AI选区改写 / AIInlineEdit

段落选区改写、逐词差异、多个版本、接受与放弃；模型调用由应用提供。

**设计与验收**

- 材质结构　选区保留底色，改写工具浮出，指令行浅凹。
- 状态与动作　预览替换范围后由用户接受或退回。
- 中断与边界　取消保留原始选区，接受仅改目标片段。

推荐先试 [选取文字发起模拟改写](../src/component-examples/kokonut-ai-inline-edit.tsx)。选取文字发起模拟改写，对照原文再决定是否采用。 仅使用本地数据，不发送请求。

- `@ksf/sdk/ai-inline-edit`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不执行真实业务、模型、录音或权限操作。 原版自动演示由展示层本地模拟，运行状态通过KSF接口传入。

- [`kokonut.ai-inline-edit`](../src/component-examples/kokonut-ai-inline-edit.tsx) 选取文字发起模拟改写。选取文字发起模拟改写，对照原文再决定是否采用。 仅使用本地数据，不发送请求。
- [`kokonut.ai-inline-edit-states`](../src/component-examples/kokonut-ai-inline-edit-states.tsx) 模拟改写失败。模拟改写失败，核对原文后重试。
- [`kokonut.ai-inline-edit-waiting`](../src/component-examples/kokonut-ai-inline-edit-waiting.tsx) 持续改写、停止与手动完成。先发起改写，再手动完成或停止；完成后可接受或放弃结果。 仅模拟操作，不提交到外部服务。

### AI-05 · 本轮模型 / AIModelSelect

显示继承的模型，允许当前请求覆盖或恢复默认。

**设计与验收**

- 材质结构　沿用 KSF 主题的文字、边界和语义色。
- 状态与动作　显示继承的模型，允许当前请求覆盖或恢复默认。
- 中断与边界　任务身份和快照由应用保存，重挂载按原编号恢复。

推荐先试 [选择本轮使用的模型](../src/component-examples/ai-model-select.tsx)。选择本轮使用的模型。本地模拟，不访问真实账号。

- `@ksf/sdk/ai-model-select`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不自行请求模型或更改业务数据。

- [`task.ai-model-select`](../src/component-examples/ai-model-select.tsx) 选择本轮使用的模型。选择本轮使用的模型。本地模拟，不访问真实账号。

### AI-06 · 推理强度 / AIEffortSelect

按模型能力列出本轮可选强度，提示不支持的配置。

**设计与验收**

- 材质结构　沿用 KSF 主题的文字、边界和语义色。
- 状态与动作　按模型能力列出本轮可选强度，提示不支持的配置。
- 中断与边界　任务身份和快照由应用保存，重挂载按原编号恢复。

推荐先试 [调整推理强度](../src/component-examples/ai-effort-select.tsx)。调整推理强度。本地模拟，不访问真实账号。

- `@ksf/sdk/ai-effort-select`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不自行请求模型或更改业务数据。

- [`task.ai-effort-select`](../src/component-examples/ai-effort-select.tsx) 调整推理强度。调整推理强度。本地模拟，不访问真实账号。

### AI-07 · 输入材料列表 / AIMaterialList

展示材料版本与范围，定位变更或超限的输入。

**设计与验收**

- 材质结构　沿用 KSF 主题的文字、边界和语义色。
- 状态与动作　展示材料版本与范围，定位变更或超限的输入。
- 中断与边界　任务身份和快照由应用保存，重挂载按原编号恢复。

推荐先试 [定位发生变化的底稿](../src/component-examples/ai-material-list.tsx)。定位发生变化的底稿。本地模拟，不访问真实账号。

- `@ksf/sdk/ai-material-list`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不自行请求模型或更改业务数据。

- [`task.ai-material-list`](../src/component-examples/ai-material-list.tsx) 定位发生变化的底稿。定位发生变化的底稿。本地模拟，不访问真实账号。

### AI-08 · 上下文预览 / AIContextPreview

检查快照中的指令、材料选段与输入预算。

**设计与验收**

- 材质结构　沿用 KSF 主题的文字、边界和语义色。
- 状态与动作　检查快照中的指令、材料选段与输入预算。
- 中断与边界　任务身份和快照由应用保存，重挂载按原编号恢复。

推荐先试 [A 稿多轮修改 · 逐版采用](../src/component-examples/ai-revise.tsx)。A 稿多轮修改 · 逐版采用。本地模拟，不访问真实账号。

- `@ksf/sdk/ai-context-preview`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不自行请求模型或更改业务数据。

- [`task.ai-context-preview`](../src/component-examples/ai-context-preview.tsx) 预览 A 稿输入。预览 A 稿输入。本地模拟，不访问真实账号。
- [`task.ai-revise`](../src/component-examples/ai-revise.tsx) A 稿多轮修改 · 逐版采用。A 稿多轮修改 · 逐版采用。本地模拟，不访问真实账号。

### AI-09 · 模型执行按钮 / AIRunButton

触发一次应用提交，等待受理和进行中时避免重复操作。

**设计与验收**

- 材质结构　沿用 KSF 主题的文字、边界和语义色。
- 状态与动作　触发一次应用提交，等待受理和进行中时避免重复操作。
- 中断与边界　任务身份和快照由应用保存，重挂载按原编号恢复。

推荐先试 [一键生成 · 项目摘要](../src/component-examples/ai-project-summary.tsx)。使用模拟项目试用停止、恢复、核对与采用，无真实模型调用。

- `@ksf/sdk/ai-run-button`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不自行请求模型或更改业务数据。

- [`task.ai-run-button`](../src/component-examples/ai-run-button.tsx) 提交期间防止重复点击。提交期间防止重复点击。本地模拟，不访问真实账号。
- [`task.ai-one-click`](../src/component-examples/ai-one-click.tsx) 一键生成 · 开场白。一键生成 · 开场白。本地模拟，不访问真实账号。
- [`task.ai-project-summary`](../src/component-examples/ai-project-summary.tsx) 一键生成 · 项目摘要。使用模拟项目试用停止、恢复、核对与采用，无真实模型调用。

### AI-10 · 模型调用状态 / AITaskStatus

从任务快照显示原模型、推理强度、尝试次数与异常。

**设计与验收**

- 材质结构　沿用 KSF 主题的文字、边界和语义色。
- 状态与动作　从任务快照显示原模型、推理强度、尝试次数与异常。
- 中断与边界　任务身份和快照由应用保存，重挂载按原编号恢复。

推荐先试 [切换任务状态](../src/component-examples/ai-task-status.tsx)。切换任务状态。本地模拟，不访问真实账号。

- `@ksf/sdk/ai-task-status`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不自行请求模型或更改业务数据。

- [`task.ai-task-status`](../src/component-examples/ai-task-status.tsx) 切换任务状态。切换任务状态。本地模拟，不访问真实账号。

### AI-11 · 停止与重试 / AITaskControls

按退出确认和结果可信状态显示停止、重试或核对动作。

**设计与验收**

- 材质结构　沿用 KSF 主题的文字、边界和语义色。
- 状态与动作　按退出确认和结果可信状态显示停止、重试或核对动作。
- 中断与边界　任务身份和快照由应用保存，重挂载按原编号恢复。

推荐先试 [模拟停止与确认](../src/component-examples/ai-task-controls.tsx)。模拟停止与确认。本地模拟，不访问真实账号。

- `@ksf/sdk/ai-task-controls`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不自行请求模型或更改业务数据。

- [`task.ai-task-controls`](../src/component-examples/ai-task-controls.tsx) 模拟停止与确认。模拟停止与确认。本地模拟，不访问真实账号。

### AI-12 · 生成结果预览 / AIResultPreview

区分已保存、已收稿和应用已采用，支持文本、JSON 和 PNG 图片预览与下载。

**设计与验收**

- 材质结构　沿用 KSF 主题的文字、边界和语义色。
- 状态与动作　区分已保存、已收稿和应用已采用，支持文本、JSON 和 PNG 图片预览与下载。
- 中断与边界　任务身份和快照由应用保存，重挂载按原编号恢复。

推荐先试 [预览图片或文本并采用](../src/component-examples/ai-result-preview.tsx)。预览图片或文本并采用。本地模拟，不访问真实账号。

- `@ksf/sdk/ai-result-preview`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不自行请求模型或更改业务数据。

- [`task.ai-result-preview`](../src/component-examples/ai-result-preview.tsx) 预览图片或文本并采用。预览图片或文本并采用。本地模拟，不访问真实账号。

### AI-13 · 增量输出 / AIStreamOutput

仅展示当前任务与本次尝试的增量，完成后让位给结果。

**设计与验收**

- 材质结构　沿用 KSF 主题的文字、边界和语义色。
- 状态与动作　仅展示当前任务与本次尝试的增量，完成后让位给结果。
- 中断与边界　任务身份和快照由应用保存，重挂载按原编号恢复。

推荐先试 [查看增量与仅最终输出](../src/component-examples/ai-stream-output.tsx)。查看增量与仅最终输出。本地模拟，不访问真实账号。

- `@ksf/sdk/ai-stream-output`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 不自行请求模型或更改业务数据。

- [`task.ai-stream-output`](../src/component-examples/ai-stream-output.tsx) 查看增量与仅最终输出。查看增量与仅最终输出。本地模拟，不访问真实账号。

## 输入与选择

槽口、边框和内件分开量。选择、焦点与错误可以共存。输入、清空、组字、候选确认、撤销和禁用都要测，不能因出现右侧操作而撑高同排控件。

### INP-01 · 单行输入框 / TextField

编辑单行文本，提供原生输入属性和焦点能力。

**设计与验收**

- 材质结构　短内影与下沿反光包住原生光标。
- 状态与动作　聚焦走线，输入时亮边跟随插入点，清空保留焦点。
- 中断与边界　组合键优先交给输入法，撤销遵循当前模式。

推荐先试 [编辑项目名](../src/component-examples/text-field-refraction.tsx)。移动光标后键入，回车确认或 Esc 放弃。

- `@ksf/sdk/text-field`。编辑单行文本，提供原生输入属性和焦点能力。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`text-field.basic`](../src/component-examples/text-field-basic.tsx) 文本与清空。受控文本、标签关联及清空后的焦点。
- [`text-field.states`](../src/component-examples/text-field-states.tsx) 错误、只读与禁用。应用提供校验结果，不中断输入。
- [`text-field.sizes`](../src/component-examples/text-field-sizes.tsx) 三种尺寸。按使用场景选择尺寸。
- [`text-field.sizes-detail`](../src/component-examples/text-field-sizes-detail.tsx) 三种尺寸。对照三种高度下文字与边缘的间距。
- [`text-field.variants`](../src/component-examples/text-field-variants.tsx) 四种外观。比较同一字段在四种背景与描边下的可读性。
- [`text-field.statuses`](../src/component-examples/text-field-statuses.tsx) 校验状态。核对提示文字和字段边界如何共同标出问题。
- [`text-field.controlled`](../src/component-examples/text-field-controlled.tsx) 受控值与外部更新。先改字段，再从外部更新，核对显示值。
- [`text-field.native-form`](../src/component-examples/text-field-native-form.tsx) 原生表单与重置。修改字段后重置表单，核对初始值。
- [`text-field.disabled`](../src/component-examples/text-field-disabled.tsx) 禁用与只读。用 Tab 移动，比较两种状态下的聚焦与编辑限制。
- [`text-field.affixes`](../src/component-examples/text-field-affixes.tsx) 前后缀与图标。识别前后缀与实际输入值的区别。
- [`text-field.clearable`](../src/component-examples/text-field-clearable.tsx) 清空与焦点归还。点击清空，接着直接输入新内容。
- [`text-field.count`](../src/component-examples/text-field-count.tsx) 字数统计与定制计数。输入文字，核对实际字数和自定义计数。
- [`text-field.focus`](../src/component-examples/text-field-focus.tsx) 通过原生ref控制焦点与选区。用外部按钮聚焦输入框或选择文字。
- [`text-field.refraction`](../src/component-examples/text-field-refraction.tsx) 编辑项目名。移动光标后键入，回车确认或 Esc 放弃。

### INP-02 · 多行输入框 / TextArea

编辑多行纯文本，控制行数与尺寸。

**设计与验收**

- 材质结构　内槽内保留行距，计数在正文之外。
- 状态与动作　随行数增高到上限，随后内部滚动。
- 中断与边界　失焦不清空，长文和错误信息各自可读。

推荐先试 [输入多行记录](../src/component-examples/text-area-basic.tsx)。输入多行记录，检查字数与换行。

- `@ksf/sdk/text-area`。编辑多行纯文本，控制行数与尺寸。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`text-area.basic`](../src/component-examples/text-area-basic.tsx) 输入多行记录。输入多行记录，检查字数与换行。
- [`text-area.states`](../src/component-examples/text-area-states.tsx) 对照只读记录、校验提示和不可编辑区域。对照只读记录、校验提示和不可编辑区域。
- [`text-area.sizes`](../src/component-examples/text-area-sizes.tsx) 三种尺寸。对照三种高度下文字与边缘的间距。
- [`text-area.variants`](../src/component-examples/text-area-variants.tsx) 四种外观。比较同一字段在四种背景与描边下的可读性。
- [`text-area.statuses`](../src/component-examples/text-area-statuses.tsx) 校验状态。核对提示文字和字段边界如何共同标出问题。
- [`text-area.controlled`](../src/component-examples/text-area-controlled.tsx) 受控值与外部更新。先改字段，再从外部更新，核对显示值。
- [`text-area.native-form`](../src/component-examples/text-area-native-form.tsx) 原生表单与重置。修改字段后重置表单，核对初始值。
- [`text-area.disabled`](../src/component-examples/text-area-disabled.tsx) 禁用与只读。用 Tab 移动，比较两种状态下的聚焦与编辑限制。
- [`text-area.autosize`](../src/component-examples/text-area-autosize.tsx) 自动增高与行数约束。逐行输入，在最大行数后改为内部滚动。
- [`text-area.count`](../src/component-examples/text-area-count.tsx) 多行计数与清空。换行输入后清空，检查计数是否归零。
- [`text-area.resize`](../src/component-examples/text-area-resize.tsx) 原生调整大小。拖动边缘改变文本区大小。
- [`text-area.focus`](../src/component-examples/text-area-focus.tsx) 多行ref与选区。通过外部操作定位并选中一段文字。

### INP-03 · 搜索框 / SearchField

表达搜索输入、清空及显式搜索动作。

**设计与验收**

- 材质结构　放大镜嵌在槽口，清除与快捷提示错位显示。
- 状态与动作　聚焦回应镜圈，输入过滤结果，方向键移动候选。
- 中断与边界　Esc 先退选词，再关候选，清空回到输入位。

推荐先试 [查找资料](../src/component-examples/search-field-refraction.tsx)。输入「评审」看匹配项补位，用方向键预选后回车。

- `@ksf/sdk/search-field`。表达搜索输入、清空及显式搜索动作。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 防抖、请求、取消和结果列表由应用管理。

- [`search-field.basic`](../src/component-examples/search-field-basic.tsx) 键入关键词后按 Enter 查看搜索结果。键入关键词后按 Enter 查看搜索结果。
- [`search-field.states`](../src/component-examples/search-field-states.tsx) 发起一次模拟查询。发起一次模拟查询，检查加载期间与停用时的按钮。
- [`search-field.sizes`](../src/component-examples/search-field-sizes.tsx) 三种尺寸。对照三种高度下文字与边缘的间距。
- [`search-field.variants`](../src/component-examples/search-field-variants.tsx) 四种外观。比较同一字段在四种背景与描边下的可读性。
- [`search-field.statuses`](../src/component-examples/search-field-statuses.tsx) 校验状态。核对提示文字和字段边界如何共同标出问题。
- [`search-field.controlled`](../src/component-examples/search-field-controlled.tsx) 受控值与外部更新。先改字段，再从外部更新，核对显示值。
- [`search-field.native-form`](../src/component-examples/search-field-native-form.tsx) 原生表单与重置。修改字段后重置表单，核对初始值。
- [`search-field.disabled`](../src/component-examples/search-field-disabled.tsx) 禁用与只读。用 Tab 移动，比较两种状态下的聚焦与编辑限制。
- [`search-field.action-text`](../src/component-examples/search-field-action-text.tsx) 带搜索文字按钮。输入关键词后用文字按钮发起搜索。
- [`search-field.async`](../src/component-examples/search-field-async.tsx) 异步搜索与加载反馈。发起本地模拟查询，观察等待和结果反馈。
- [`search-field.clear`](../src/component-examples/search-field-clear.tsx) 前缀与一键清空。清空关键词，检查前缀是否保留。
- [`search-field.refraction`](../src/component-examples/search-field-refraction.tsx) 查找资料。输入「评审」看匹配项补位，用方向键预选后回车。

### INP-04 · 数值输入 / NumberField

采集数值并表达步长、范围与本地化格式。

**设计与验收**

- 材质结构　等宽读数夹在步进键之间，单位安静。
- 状态与动作　单点、长按与键盘同步步长，只翻变化位。
- 中断与边界　到达上下限停下，失焦或取消终止连发。

推荐先试 [时长微调](../src/component-examples/number-field-refraction.tsx)。长按加减看数字滚动，移出按键后松手取消。

- `@ksf/sdk/number-field`。采集数值并表达步长、范围与本地化格式。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 金额精度与高精度运算由应用处理；不提供格式化字符串解析。

- [`number-field.basic`](../src/component-examples/number-field-basic.tsx) 键入或逐步增减。键入或逐步增减，核对当前数值。
- [`number-field.states`](../src/component-examples/number-field-states.tsx) 每步增加 0.25。每步增加 0.25，比较键入和步进的数值。
- [`number-field.sizes`](../src/component-examples/number-field-sizes.tsx) 三种尺寸。对照三种高度下文字与边缘的间距。
- [`number-field.variants`](../src/component-examples/number-field-variants.tsx) 四种外观。比较同一字段在四种背景与描边下的可读性。
- [`number-field.statuses`](../src/component-examples/number-field-statuses.tsx) 校验状态。核对提示文字和字段边界如何共同标出问题。
- [`number-field.controlled`](../src/component-examples/number-field-controlled.tsx) 受控值与外部更新。先改字段，再从外部更新，核对显示值。
- [`number-field.native-form`](../src/component-examples/number-field-native-form.tsx) 原生表单与重置。修改字段后重置表单，核对初始值。
- [`number-field.disabled`](../src/component-examples/number-field-disabled.tsx) 禁用与只读。用 Tab 移动，比较两种状态下的聚焦与编辑限制。
- [`number-field.step`](../src/component-examples/number-field-step.tsx) 小数与步长。连续步进，核对小数位与增量。
- [`number-field.constraints`](../src/component-examples/number-field-constraints.tsx) 数值上下限。到达边界后继续增减，检查有效值。
- [`number-field.prefix-suffix`](../src/component-examples/number-field-prefix-suffix.tsx) 前后缀与单位。区分数值与两侧的单位文字。
- [`number-field.without-controls`](../src/component-examples/number-field-without-controls.tsx) 隐藏步进按钮。直接键入数字完成修改。
- [`number-field.format-composition`](../src/component-examples/number-field-format-composition.tsx) 数值编辑与格式化展示。输入后移开焦点，比较编辑值和展示格式。
- [`number-field.refraction`](../src/component-examples/number-field-refraction.tsx) 时长微调。长按加减看数字滚动，移出按键后松手取消。

### INP-05 · 复选框 / Checkbox

表达独立勾选或多项选择，可表示部分选中。

**设计与验收**

- 材质结构　微凹空框、钴蓝实面及清晰白勾。
- 状态与动作　边缘先压入，勾线分两笔写完，半选显示短横。
- 中断与边界　反选由原位置收笔，禁用不响应。

推荐先试 [连续勾选](../src/component-examples/checkbox-refraction.tsx)。按住一项横划多选，原路划回还原勾画。

- `@ksf/sdk/checkbox`。表达独立勾选或多项选择，可表示部分选中。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`checkbox.basic`](../src/component-examples/checkbox-basic.tsx) 轻点标签或按空格。轻点标签或按空格，核对勾选结果。
- [`checkbox.states`](../src/component-examples/checkbox-states.tsx) 切换接收提醒。切换接收提醒，再查看停用项和归档选项。
- [`checkbox.controlled`](../src/component-examples/checkbox-controlled.tsx) 受控勾选。勾选后对照外部记录的布尔值。
- [`checkbox.group`](../src/component-examples/checkbox-group.tsx) 复选框组。同时选择多项，再取消其中一项。
- [`checkbox.select-all`](../src/component-examples/checkbox-select-all.tsx) 全选与不确定状态。选择部分资料查看半选，再切换全选。
- [`checkbox.layout`](../src/component-examples/checkbox-layout.tsx) 自定义排列。对照不同排布下的标签与勾选范围。
- [`checkbox.disabled`](../src/component-examples/checkbox-disabled.tsx) 不可用与部分不可用。比较整组停用和个别条目停用。
- [`checkbox.form`](../src/component-examples/checkbox-form.tsx) 表单原生值与重置。勾选后重置表单，检查默认值。
- [`checkbox.refraction`](../src/component-examples/checkbox-refraction.tsx) 连续勾选。按住一项横划多选，原路划回还原勾画。

### INP-06 · 单选组 / RadioGroup

在一组互斥选项中选择一个值。

**设计与验收**

- 材质结构　浅凹圆座与单颗蓝芯，外圈固定。
- 状态与动作　方向键迁移选中点，蓝芯晚于外圈落稳。
- 中断与边界　跳过不可用项，受控值拒绝更新时回原位。

推荐先试 [优先级切换](../src/component-examples/radio-group-refraction.tsx)。按左右键换项，观察内点从一个圆心移向下一个。

- `@ksf/sdk/radio-group`。在一组互斥选项中选择一个值。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`radio-group.basic`](../src/component-examples/radio-group-basic.tsx) 用方向键在同组内切换。用方向键在同组内切换，检查唯一选项。
- [`radio-group.states`](../src/component-examples/radio-group-states.tsx) 按方向键切换竖排选项。按方向键切换竖排选项，比较整组停用的焦点。
- [`radio-group.vertical`](../src/component-examples/radio-group-vertical.tsx) 垂直单选组。从上至下切换选项，每次只选一项。
- [`radio-group.buttons`](../src/component-examples/radio-group-buttons.tsx) 按钮式单选。在相连的按钮中切换当前项。
- [`radio-group.sizes`](../src/component-examples/radio-group-sizes.tsx) 按钮单选尺寸。对照不同高度下文字的垂直位置。
- [`radio-group.block`](../src/component-examples/radio-group-block.tsx) 占满容器的单选按钮。调整父容器宽度，比较各选项的占比。
- [`radio-group.controlled`](../src/component-examples/radio-group-controlled.tsx) 受控值与不可用项。对照外部值，尝试选择禁用项。
- [`radio-group.icons`](../src/component-examples/radio-group-icons.tsx) 图标选项。结合图形辨认当前选项。
- [`radio-group.form`](../src/component-examples/radio-group-form.tsx) 原生name与表单重置。切换后重置，核对同名控件的表单值。
- [`radio-group.refraction`](../src/component-examples/radio-group-refraction.tsx) 优先级切换。按左右键换项，观察内点从一个圆心移向下一个。

### INP-07 · 开关 / Switch

表达可立即理解的开启/关闭选项。

**设计与验收**

- 材质结构　短槽、齿边滑钮及内部点阵。
- 状态与动作　拖动关联光向、点阵收拢与滑钮，松手吸向有效端。
- 中断与边界　半程反向沿当前速度继续，取消回到已提交值。

推荐先试 [拖动与折返](../src/component-examples/switch-refraction.tsx)。按住滑钮往返拖动，观察标记收拢和轨道反光。

- `@ksf/sdk/switch`。表达可立即理解的开启/关闭选项。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`switch.basic`](../src/component-examples/switch-basic.tsx) 切换开关。切换开关，核对外部记录的状态。
- [`switch.states`](../src/component-examples/switch-states.tsx) 试用紧凑开关。试用紧凑开关，确认停用项的状态保持不变。
- [`switch.text`](../src/component-examples/switch-text.tsx) 带状态文字。切换后核对开关上的文字。
- [`switch.icons`](../src/component-examples/switch-icons.tsx) 带图标的状态。比较开与关两种状态的图形。
- [`switch.loading`](../src/component-examples/switch-loading.tsx) 加载期间不可重复切换。等待时再次按下，检查重复操作是否被拦截。
- [`switch.sizes`](../src/component-examples/switch-sizes.tsx) 两种尺寸。对照常规与紧凑开关的滑钮行程。
- [`switch.disabled`](../src/component-examples/switch-disabled.tsx) 禁用状态。点击停用的开关，状态保持不变。
- [`switch.controlled`](../src/component-examples/switch-controlled.tsx) 受控开关。点击或拖动滑钮，按 Esc 取消拖动。用外部按钮切换，观察滑钮反向归位。
- [`switch.refraction`](../src/component-examples/switch-refraction.tsx) 拖动与折返。按住滑钮往返拖动，观察标记收拢和轨道反光。

### INP-08 · 选择器 / Select

从预先给定的选项中选择一个或多个值。

**设计与验收**

- 材质结构　当前值和箭头共用固定凹槽，候选纸菜单浮出。
- 状态与动作　从下沿衔接候选，展开后定位到所选值。
- 中断与边界　Esc 回入口，未确认时不替换原值。

推荐先试 [可见范围](../src/component-examples/select-refraction.tsx)。打开后移动指针或用方向键预选，回车确认。

- `@ksf/sdk/select`。从预先给定的选项中选择一个或多个值。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 单选使用真实select与KSF候选列表；标签多选用TagsInput，大数据虚拟滚动后续评估。

- [`select.basic`](../src/component-examples/select-basic.tsx) 打开选项列表。打开选项列表，用方向键定位并确认。
- [`select.states`](../src/component-examples/select-states.tsx) 从分组列表中选择一项。从分组列表中选择一项，对照错误和停用提示。
- [`select.sizes`](../src/component-examples/select-sizes.tsx) 三种尺寸。对照三种高度下文字与边缘的间距。
- [`select.variants`](../src/component-examples/select-variants.tsx) 四种外观。比较同一字段在四种背景与描边下的可读性。
- [`select.statuses`](../src/component-examples/select-statuses.tsx) 校验状态。核对提示文字和字段边界如何共同标出问题。
- [`select.controlled`](../src/component-examples/select-controlled.tsx) 受控值与外部更新。先改字段，再从外部更新，核对显示值。
- [`select.native-form`](../src/component-examples/select-native-form.tsx) 原生表单与重置。修改字段后重置表单，核对初始值。
- [`select.disabled`](../src/component-examples/select-disabled.tsx) 禁用控件与选项。查看整个选择器和单个选项的停用区别。
- [`select.groups`](../src/component-examples/select-groups.tsx) 分组选项。展开后按分组标题查找选项。
- [`select.clear`](../src/component-examples/select-clear.tsx) 允许清空。清除当前项，重新选择。
- [`select.dependent`](../src/component-examples/select-dependent.tsx) 两个选择器联动。更改前一项，核对下一项的可选范围。
- [`select.large-options`](../src/component-examples/select-large-options.tsx) 较多本地选项。在本地长列表里定位目标选项。
- [`select.refraction`](../src/component-examples/select-refraction.tsx) 可见范围。打开后移动指针或用方向键预选，回车确认。

### INP-09 · 可搜索选择器 / Combobox

通过输入检索选项并完成选择。

**设计与验收**

- 材质结构　输入槽与候选列表同宽，强调命中词。
- 状态与动作　输入过滤，方向键改变活动项，确认后显示选值。
- 中断与边界　取消或清空可再次输入，异步结果按查询隔离。

推荐先试 [输入一段名称](../src/component-examples/combobox-basic.tsx)。输入一段名称，从匹配建议中选择。

- `@ksf/sdk/combobox`。通过输入检索选项并完成选择。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 远程检索与业务请求由应用更新options；海量虚拟候选暂未覆盖。

- [`combobox.basic`](../src/component-examples/combobox-basic.tsx) 输入一段名称。输入一段名称，从匹配建议中选择。
- [`combobox.states`](../src/component-examples/combobox-states.tsx) 输入列表以外的值。输入列表以外的值，查看无候选时的反馈。
- [`combobox.sizes`](../src/component-examples/combobox-sizes.tsx) 三种尺寸。对照三种高度下文字与边缘的间距。
- [`combobox.variants`](../src/component-examples/combobox-variants.tsx) 四种外观。比较同一字段在四种背景与描边下的可读性。
- [`combobox.statuses`](../src/component-examples/combobox-statuses.tsx) 校验状态。核对提示文字和字段边界如何共同标出问题。
- [`combobox.controlled`](../src/component-examples/combobox-controlled.tsx) 受控值与外部更新。先改字段，再从外部更新，核对显示值。
- [`combobox.native-form`](../src/component-examples/combobox-native-form.tsx) 原生表单与重置。修改字段后重置表单，核对初始值。
- [`combobox.disabled`](../src/component-examples/combobox-disabled.tsx) 禁用与只读。用 Tab 移动，比较两种状态下的聚焦与编辑限制。
- [`combobox.suggestions`](../src/component-examples/combobox-suggestions.tsx) 输入建议与自由文本。输入建议以外的文字，检查能否保留。
- [`combobox.restricted`](../src/component-examples/combobox-restricted.tsx) 只允许已有选项。输入不匹配的内容，检查提交限制。
- [`combobox.custom-options`](../src/component-examples/combobox-custom-options.tsx) 自定义建议内容。检查建议中的补充信息与最终取值。
- [`combobox.dynamic-options`](../src/component-examples/combobox-dynamic-options.tsx) 输入联动建议。继续输入，观察候选集变化。

### INP-10 · 滑块 / Slider

通过拖动或键盘选择连续值或数值区间。

**设计与验收**

- 材质结构　凹入刻度尺与数字窗，钴蓝滑键留指槽。
- 状态与动作　光斑、读数与刻度让位同步，滑键随速度起伏。
- 中断与边界　拖回能连续折返，取消或松手结束捕获。

推荐先试 [刻度与原值](../src/component-examples/slider-refraction.tsx)。反向拖动，观察起点、差值与刻度起伏，Esc 恢复。

- `@ksf/sdk/slider`。通过拖动或键盘选择连续值或数值区间。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 动态增加／删除范围端点和任意非连续刻度吸附后续评估。

- [`slider.basic`](../src/component-examples/slider-basic.tsx) 拖动把手。拖动把手，再用方向键微调数值。
- [`slider.states`](../src/component-examples/slider-states.tsx) 拖动竖直轨道。拖动竖直轨道，再对照固定区间与停用项。
- [`slider.range`](../src/component-examples/slider-range.tsx) 双滑块范围。分别拖动两个端点，核对区间。
- [`slider.steps`](../src/component-examples/slider-steps.tsx) 离散步长。用方向键移动一格，查看步长。
- [`slider.marks`](../src/component-examples/slider-marks.tsx) 刻度标签与点击定位。点击刻度直接定位，再拖动微调。
- [`slider.formatted`](../src/component-examples/slider-formatted.tsx) 格式化当前值。对照刻度位置与格式化读数。
- [`slider.number-combination`](../src/component-examples/slider-number-combination.tsx) 数字框与滑块联动。修改数字或拖动把手，两端同步显示。
- [`slider.vertical`](../src/component-examples/slider-vertical.tsx) 垂直单值与范围。在纵向轨道上分别调整数值和区间。
- [`slider.disabled`](../src/component-examples/slider-disabled.tsx) 禁用与只读。比较停用和只读状态下的焦点与取值。
- [`slider.range-marks`](../src/component-examples/slider-range-marks.tsx) 范围与刻度组合。将两个端点分别移到指定刻度。
- [`slider.refraction`](../src/component-examples/slider-refraction.tsx) 刻度与原值。反向拖动，观察起点、差值与刻度起伏，Esc 恢复。

### INP-13 · 颜色选择 / ColorPicker

选择并编辑应用允许的颜色值。

**设计与验收**

- 材质结构　色样自身有切边，焦点描边在色面外。
- 状态与动作　悬停微抬，选择后边缘和白点共同确认。
- 中断与边界　取消弹层保留原色，透明色用棋盘区分。

推荐先试 [直接选色](../src/component-examples/color-picker-refraction.tsx)。沿色样滑动看色值与预选框，松开落位。

- `@ksf/sdk/color-picker`。选择并编辑应用允许的颜色值。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 多色标渐变、拖动色标与复杂颜色空间后续评估；native模式保持平台原生差异。

- [`color-picker.basic`](../src/component-examples/color-picker-basic.tsx) 打开面板调色。打开面板调色，核对触发色块。
- [`color-picker.states`](../src/component-examples/color-picker-states.tsx) 打开原生颜色面板。打开原生颜色面板，比较禁用的色块。
- [`color-picker.sizes`](../src/component-examples/color-picker-sizes.tsx) 颜色触发器尺寸。比较触发色块与相邻控件的高度。
- [`color-picker.alpha`](../src/component-examples/color-picker-alpha.tsx) 透明度选择。降低不透明度，查看色块与背景的混合。
- [`color-picker.formats`](../src/component-examples/color-picker-formats.tsx) HEX／HSB／RGB显示与编辑。切换色值格式，编辑后核对色块。
- [`color-picker.gradient`](../src/component-examples/color-picker-gradient.tsx) 单色与渐变色标。切换单色与渐变，调整色标。
- [`color-picker.presets`](../src/component-examples/color-picker-presets.tsx) 预设颜色。从预设色中选取并核对当前值。
- [`color-picker.inline`](../src/component-examples/color-picker-inline.tsx) 内嵌颜色面板。直接在嵌入面板内调整颜色。
- [`color-picker.controlled`](../src/component-examples/color-picker-controlled.tsx) 受控颜色值。选色后对照外部记录的色值。
- [`color-picker.controlled-popup`](../src/component-examples/color-picker-controlled-popup.tsx) 受控颜色面板。从外部改变面板的开合状态。
- [`color-picker.clear`](../src/component-examples/color-picker-clear.tsx) 清空颜色与表单值。移除选色，检查表单中的值。
- [`color-picker.read-only`](../src/component-examples/color-picker-read-only.tsx) 禁用与只读。对照停用或只读时可进入的区域。
- [`color-picker.footer`](../src/component-examples/color-picker-footer.tsx) 自定义面板补充内容。在选色面板中使用额外操作。
- [`color-picker.native`](../src/component-examples/color-picker-native.tsx) 原生拾色器接入。从原生选择器返回，检查颜色如何写回。
- [`color-picker.refraction`](../src/component-examples/color-picker-refraction.tsx) 直接选色。沿色样滑动看色值与预选框，松开落位。

### INP-14 · 文件选择 / FilePicker

选择文件并展示已选项，允许移除选择。

**设计与验收**

- 材质结构　文件签沿纸面排列，入口与名称保持距离。
- 状态与动作　选择后按文件显示名称和状态，长名可查全。
- 中断与边界　系统取消保持原清单，错误逐文件恢复。

推荐先试 [接收与基础交互](../src/component-examples/file-picker-basic.tsx)。实际选择、条目或模拟传输。

- `@ksf/sdk/file-picker`。选择文件并展示已选项，允许移除选择。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供上传服务、认证或自动持久化；目录递归、分片续传、拖动排序和图片裁剪后续按需要接入。

- [`file-picker.basic`](../src/component-examples/file-picker-basic.tsx) 接收与基础交互。实际选择、条目或模拟传输。
- [`file-picker.states`](../src/component-examples/file-picker-states.tsx) 限制、失败与队列。拒绝、禁用、取消和重试按组件职责展示。
- [`file-picker.single`](../src/component-examples/file-picker-single.tsx) 单文件选择替换。重新选择，核对原来的文件是否被替换。
- [`file-picker.accept`](../src/component-examples/file-picker-accept.tsx) 文件类型与大小。尝试不符合要求的文件，查看反馈。
- [`file-picker.no-list`](../src/component-examples/file-picker-no-list.tsx) 隐藏默认列表。核对调用方接收的文件与展示区域。
- [`file-picker.disabled`](../src/component-examples/file-picker-disabled.tsx) 禁用选择。确认停用时无法再次选择。
- [`file-picker.custom`](../src/component-examples/file-picker-custom.tsx) 接入应用文件选择机制。观察应用提供的选择入口如何返回文件。
- [`file-picker.failure`](../src/component-examples/file-picker-failure.tsx) 选择失败与恢复。模拟选择失败，恢复后再试。

### INP-15 · 切换组／分段选择 / ToggleGroup

切换一组模式或选项。

**设计与验收**

- 材质结构　单一内槽承托一块钴蓝键，分段无独立外框。
- 状态与动作　两端弹簧先拉长后收稳，白墨严格随键沿逐字切换。
- 中断与边界　反向继承速度，禁用项可被经过但不落位，减动直接就位。

推荐先试 [拖动选中块](../src/component-examples/toggle-group-refraction.tsx)。从选中块一端拖到另一项，再中途折返。

- `@ksf/sdk/toggle-group`。切换一组模式或选项。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`toggle-group.basic`](../src/component-examples/toggle-group-basic.tsx) 在选项间切换。在选项间切换，查看底面和当前值。
- [`toggle-group.states`](../src/component-examples/toggle-group-states.tsx) 伸缩窗口。伸缩窗口，检查选中块与停用分段的范围。
- [`toggle-group.icons`](../src/component-examples/toggle-group-icons.tsx) 图标分段选择。用图形切换展示方式。
- [`toggle-group.sizes`](../src/component-examples/toggle-group-sizes.tsx) 分段尺寸。比较不同高度下选中块的内缩量。
- [`toggle-group.block`](../src/component-examples/toggle-group-block.tsx) 自适应容器宽度。改变容器宽度，核对每段的可用空间。
- [`toggle-group.round`](../src/component-examples/toggle-group-round.tsx) 圆角分段选择。在圆弧轨道内切换选中项。
- [`toggle-group.vertical`](../src/component-examples/toggle-group-vertical.tsx) 垂直分段。从上到下移动选中位置。
- [`toggle-group.disabled`](../src/component-examples/toggle-group-disabled.tsx) 停用与部分停用。分别尝试整组和单项停用。
- [`toggle-group.refraction`](../src/component-examples/toggle-group-refraction.tsx) 拖动选中块。从选中块一端拖到另一项，再中途折返。

### INP-16 · 滚轮选择 / WheelPicker

以滚轮选择离散值或多列值。

**设计与验收**

- 材质结构　滚轮上下口内凹，中央读数最实，远端沿弧面隐去。
- 状态与动作　滚动带余程，靠近中心后按项吸附。
- 中断与边界　重新触摸接管惯性，键盘逐项选择。

推荐先试 [三列圆柱滚轮与惯性落定](../src/component-examples/kokonut-wheel-picker.tsx)。圆柱双层选带、循环与弹簧；仅落定时提交选择。

- `@ksf/sdk/wheel-picker`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 单个滚轮选项禁用不在本接口中；可禁用整列/整组。

- [`kokonut.wheel-picker`](../src/component-examples/kokonut-wheel-picker.tsx) 三列圆柱滚轮与惯性落定。圆柱双层选带、循环与弹簧；仅落定时提交选择。
- [`kokonut.wheel-picker-states`](../src/component-examples/kokonut-wheel-picker-states.tsx) 单列、禁用与空选项。禁用后停止动效；空选项不启动滚轮算法。

### INP-17 · 旋钮输入 / Dial

通过旋转/键盘调整有界数值。

**设计与验收**

- 材质结构　瓷面齿缘、短橙指针与分段刻度。
- 状态与动作　转角同步刻度、偏光和数字，速度决定释放后的回稳。
- 中断与边界　跨角度起点不突跳，取消后不继续提交。

推荐先试 [旋钮与惯性](../src/component-examples/dial-refraction.tsx)。沿外圈转动，再按住圆心上下微调，双击复位。

- `@ksf/sdk/dial`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.detent-dial`](../src/component-examples/kokonut-detent-dial.tsx) 刻度波浪、惯性与磁性档位。沿真实指针角度计算转动，保留刻度波浪和阻尼。
- [`kokonut.detent-dial-states`](../src/component-examples/kokonut-detent-dial-states.tsx) 小数档位与禁用。范围、步长与禁用由应用显式指定。
- [`dial.refraction`](../src/component-examples/dial-refraction.tsx) 旋钮与惯性。沿外圈转动，再按住圆心上下微调，双击复位。

### INP-18 · 评分与评价 / Rating

采集等级评分或评价值。

**设计与验收**

- 材质结构　暖色星面、细棱与浅色空轮廓。
- 状态与动作　扫过时预览目标星，确认后按变化范围回弹。
- 中断与边界　移出恢复已选分数，禁用只读仍可辨。

推荐先试 [预览与评分](../src/component-examples/rating-refraction.tsx)。沿星级往返移动，比较预览和已选位置。

- `@ksf/sdk/rating`。采集等级评分或评价值。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`rating.basic`](../src/component-examples/rating-basic.tsx) 悬停预览分值。悬停预览分值，点击确认。
- [`rating.states`](../src/component-examples/rating-states.tsx) 重复点击当前值。重复点击当前值，对照不可清空和十分制评分。
- [`rating.half`](../src/component-examples/rating-half.tsx) 半星评分。在星形左右两半选择不同分数。
- [`rating.tooltips`](../src/component-examples/rating-tooltips.tsx) 评分说明。移动指针，对照每个分数的含义。
- [`rating.custom-character`](../src/component-examples/rating-custom-character.tsx) 自定义评分字符。比较同一分值在不同符号上的填充。
- [`rating.readonly`](../src/component-examples/rating-readonly.tsx) 只读与禁用评分。核对只读和禁用评分的可操作范围。
- [`rating.clear`](../src/component-examples/rating-clear.tsx) 再次点击清除与禁止清除。重复点击同一分值，比较两种清除规则。
- [`rating.size`](../src/component-examples/rating-size.tsx) 自定义显示尺寸。查看不同大小下半格的识别度。
- [`rating.refraction`](../src/component-examples/rating-refraction.tsx) 预览与评分。沿星级往返移动，比较预览和已选位置。

### INP-19 · 分段验证码输入 / OTPInput

处理固定长度字符槽、粘贴与自动填充呈现。

**设计与验收**

- 材质结构　每一位始终内凹，已填位加深字色，当前位显示光标。
- 状态与动作　输入槽保持固定，数字逐位显现。粘贴时按顺序填入，焦点随之推进。
- 中断与边界　回删停在实际空位，错误后保持可更正。

推荐先试 [逐位输入](../src/component-examples/otp-input-refraction.tsx)。补齐后三位，再连续退格看光标与数字回落。

- `@ksf/sdk/otp-input`。处理固定长度字符槽、粘贴与自动填充呈现。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 验证码发送、有效期及校验由应用负责。

- [`otp-input.basic`](../src/component-examples/otp-input-basic.tsx) 连续输入验证码。连续输入验证码，再退格修改。
- [`otp-input.states`](../src/component-examples/otp-input-states.tsx) 输入四位密文。输入四位密文，检查停用后的输入限制。
- [`otp-input.lengths`](../src/component-examples/otp-input-lengths.tsx) 验证码长度。输入到最后一格，检查长度限制。
- [`otp-input.separators`](../src/component-examples/otp-input-separators.tsx) 分隔符。按分组阅读，分隔符不参与输入。
- [`otp-input.mask`](../src/component-examples/otp-input-mask.tsx) 遮蔽输入。逐位输入，检查已填字符的遮蔽。
- [`otp-input.format`](../src/component-examples/otp-input-format.tsx) 自定义格式化。输入不同字符，核对格式化后的值。
- [`otp-input.complete`](../src/component-examples/otp-input-complete.tsx) 完成事件与外部清空。填满后检查完成事件，再从外部清空。
- [`otp-input.sizes`](../src/component-examples/otp-input-sizes.tsx) 验证码尺寸。比较每格尺寸和字符间隔。
- [`otp-input.disabled`](../src/component-examples/otp-input-disabled.tsx) 禁用与只读验证码。比较停用和只读验证码的输入限制。
- [`otp-input.refraction`](../src/component-examples/otp-input-refraction.tsx) 逐位输入。补齐后三位，再连续退格看光标与数字回落。

### INP-21 · 拖入接收区 / Dropzone

表达拖入目标、已选文件和接受/拒绝提示。

**设计与验收**

- 材质结构　纸面留出虚线落区，图形与说明对齐。
- 状态与动作　有效文件到达才点亮边界，释放显示接收结果。
- 中断与边界　拖离恢复原态，无效文件说明限制。

推荐先试 [接收与基础交互](../src/component-examples/dropzone-basic.tsx)。实际选择、条目或模拟传输。

- `@ksf/sdk/dropzone`。表达拖入目标、已选文件和接受/拒绝提示。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供上传服务、认证或自动持久化；目录递归、分片续传、拖动排序和图片裁剪后续按需要接入。

- [`dropzone.basic`](../src/component-examples/dropzone-basic.tsx) 接收与基础交互。实际选择、条目或模拟传输。
- [`dropzone.states`](../src/component-examples/dropzone-states.tsx) 限制、失败与队列。拒绝、禁用、取消和重试按组件职责展示。
- [`dropzone.paste`](../src/component-examples/dropzone-paste.tsx) 聚焦区域后粘贴文件。聚焦后粘贴，核对接收的文件。
- [`dropzone.single`](../src/component-examples/dropzone-single.tsx) 单次单文件。一次放入多个文件，查看单文件限制。
- [`dropzone.rules`](../src/component-examples/dropzone-rules.tsx) 类型、大小与数量。检查格式、体积和个数限制的反馈。
- [`dropzone.disabled`](../src/component-examples/dropzone-disabled.tsx) 禁用拖放。将文件移入停用区域，检查接收状态。
- [`dropzone.custom`](../src/component-examples/dropzone-custom.tsx) 拖放区域的自定义内容。查看提示内容与可投放范围。

### INP-22 · 标签输入 / TagsInput

输入多个词条，支持建议、创建和删除。

**设计与验收**

- 材质结构　输入位置为凹槽，已选标签为平面色边纸签，移除位独立。
- 状态与动作　确认生成短签，删除后邻签按原位置补位。
- 中断与边界　组合输入不提前拆词，取消保留其余标签。

推荐先试 [标签增删](../src/component-examples/tags-input-refraction.tsx)。移除首项看相邻项补位，回车添加标签。

- `@ksf/sdk/tags-input`。输入多个词条，支持建议、创建和删除。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`tags-input.basic`](../src/component-examples/tags-input-basic.tsx) 确认标签后再次输入相同内容。确认标签后再次输入相同内容，检查重复提示。
- [`tags-input.states`](../src/component-examples/tags-input-states.tsx) 从候选中选择多个标签。从候选中选择多个标签，检查停用后是否可移除。
- [`tags-input.sizes`](../src/component-examples/tags-input-sizes.tsx) 三种尺寸。对照三种高度下文字与边缘的间距。
- [`tags-input.variants`](../src/component-examples/tags-input-variants.tsx) 四种外观。比较同一字段在四种背景与描边下的可读性。
- [`tags-input.status`](../src/component-examples/tags-input-status.tsx) 错误与警告。区分必须修正的错误与可继续的提醒。
- [`tags-input.disabled`](../src/component-examples/tags-input-disabled.tsx) 禁用与初始值。检查停用时能否读到已填内容。
- [`tags-input.controlled`](../src/component-examples/tags-input-controlled.tsx) 受控选择与外部清空。选中一项后从外部清空，核对选中区。
- [`tags-input.restricted`](../src/component-examples/tags-input-restricted.tsx) 只选建议与标签上限。选择候选项直到上限，再尝试输入新词。
- [`tags-input.create`](../src/component-examples/tags-input-create.tsx) 创建、去重与删除标签。连续输入相同标签，再逐个移除。
- [`tags-input.form`](../src/component-examples/tags-input-form.tsx) 多值原生表单。选择多项，检查表单中提交的值。
- [`tags-input.refraction`](../src/component-examples/tags-input-refraction.tsx) 标签增删。移除首项看相邻项补位，回车添加标签。

### INP-23 · 级联选择 / Cascader

按父子层级逐级选择路径。

**设计与验收**

- 材质结构　并列纸栏用细线标明层级，父路径持续点亮。
- 状态与动作　沿父项展开下一栏，叶子确定完整路径。
- 中断与边界　向上退一层保留父项，取消不提交半条路径。

推荐先试 [逐级进入子项](../src/component-examples/cascader-basic.tsx)。逐级进入子项，核对最终的路径。

- `@ksf/sdk/cascader`。按父子层级逐级选择路径。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 多路径复选、悬停展开及自定义完整选择面板后续评估。

- [`cascader.basic`](../src/component-examples/cascader-basic.tsx) 逐级进入子项。逐级进入子项，核对最终的路径。
- [`cascader.states`](../src/component-examples/cascader-states.tsx) 查看预填路径。查看预填路径，再试试停用字段和空数据。
- [`cascader.sizes`](../src/component-examples/cascader-sizes.tsx) 三种尺寸。对照三种高度下文字与边缘的间距。
- [`cascader.variants`](../src/component-examples/cascader-variants.tsx) 四种外观。比较同一字段在四种背景与描边下的可读性。
- [`cascader.status`](../src/component-examples/cascader-status.tsx) 错误与警告。区分必须修正的错误与可继续的提醒。
- [`cascader.disabled`](../src/component-examples/cascader-disabled.tsx) 禁用与初始值。检查停用时能否读到已填内容。
- [`cascader.controlled`](../src/component-examples/cascader-controlled.tsx) 受控选择与外部清空。选中一项后从外部清空，核对选中区。
- [`cascader.search`](../src/component-examples/cascader-search.tsx) 搜索完整路径。输入路径中的一段，查看完整匹配结果。
- [`cascader.parents`](../src/component-examples/cascader-parents.tsx) 允许选择中间层级。停在中间一级，检查能否确认选择。
- [`cascader.dynamic`](../src/component-examples/cascader-dynamic.tsx) 按浏览路径补充子级。逐层打开，查看子级出现的时机。
- [`cascader.clear`](../src/component-examples/cascader-clear.tsx) 初始完整路径与清空。核对预填路径，清空后重新定位。

### INP-24 · 树形选择 / TreeSelect

在树结构中选取一个或多个节点并回填字段。

**设计与验收**

- 材质结构　候选树有缩进与细枝，选值在输入区回显。
- 状态与动作　展开和选择分开处理，多选时同步父子标记。
- 中断与边界　收起分支保留已选项，关闭返回触发处。

推荐先试 [展开分支后选择节点](../src/component-examples/tree-select-basic.tsx)。展开分支后选择节点，检查输入区。

- `@ksf/sdk/tree-select`。在树结构中选取一个或多个节点并回填字段。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 海量虚拟树和服务端懒加载节点后续评估。

- [`tree-select.basic`](../src/component-examples/tree-select-basic.tsx) 展开分支后选择节点。展开分支后选择节点，检查输入区。
- [`tree-select.states`](../src/component-examples/tree-select-states.tsx) 展开多选目录。展开多选目录，与停用状态对照。
- [`tree-select.sizes`](../src/component-examples/tree-select-sizes.tsx) 三种尺寸。对照三种高度下文字与边缘的间距。
- [`tree-select.variants`](../src/component-examples/tree-select-variants.tsx) 四种外观。比较同一字段在四种背景与描边下的可读性。
- [`tree-select.status`](../src/component-examples/tree-select-status.tsx) 错误与警告。区分必须修正的错误与可继续的提醒。
- [`tree-select.disabled`](../src/component-examples/tree-select-disabled.tsx) 禁用与初始值。检查停用时能否读到已填内容。
- [`tree-select.controlled`](../src/component-examples/tree-select-controlled.tsx) 受控选择与外部清空。选中一项后从外部清空，核对选中区。
- [`tree-select.independent`](../src/component-examples/tree-select-independent.tsx) 独立多选。分别选择父项和子项，观察独立取值。
- [`tree-select.cascade`](../src/component-examples/tree-select-cascade.tsx) 父子级联勾选。切换父项，核对子项与半选状态。
- [`tree-select.leaf`](../src/component-examples/tree-select-leaf.tsx) 仅选择叶子。尝试选择分支和末级节点。
- [`tree-select.search`](../src/component-examples/tree-select-search.tsx) 搜索与保留选择。搜索另一项后，原有选择仍可查看。
- [`tree-select.tags`](../src/component-examples/tree-select-tags.tsx) 选择摘要与超量折叠。连续选中多项，检查超出部分的数量。
- [`tree-select.custom`](../src/component-examples/tree-select-custom.tsx) 自定义选择显示。比较选中区的文案与树中的原始标签。

### INP-25 · 穿梭选择 / Transfer

并排展示可选与已选集合，并调整成员归属。

**设计与验收**

- 材质结构　左右两张清单，计数与操作区独立。
- 状态与动作　批量移动只改勾选集合，数量和空态同步。
- 中断与边界　筛选不误删隐藏项，禁用内容原地保留。

推荐先试 [勾选左列条目](../src/component-examples/transfer-basic.tsx)。勾选左列条目，移到右侧再移回。

- `@ksf/sdk/transfer`。并排展示可选与已选集合，并调整成员归属。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 超大列表虚拟化和复杂懒加载树穿梭后续评估。

- [`transfer.basic`](../src/component-examples/transfer-basic.tsx) 勾选左列条目。勾选左列条目，移到右侧再移回。
- [`transfer.states`](../src/component-examples/transfer-states.tsx) 对比空列表与不允许分配的列表。对比空列表与不允许分配的列表。
- [`transfer.oneway`](../src/component-examples/transfer-oneway.tsx) 单向穿梭与目标项移除。将条目移至目标区，再从目标列表移除。
- [`transfer.pagination`](../src/component-examples/transfer-pagination.tsx) 列表内分页。单独翻动一列，核对另一列的位置。
- [`transfer.search`](../src/component-examples/transfer-search.tsx) 双列独立搜索。分别输入关键词，比较两边的过滤结果。
- [`transfer.custom`](../src/component-examples/transfer-custom.tsx) 自定义标题、操作与页脚。检查两列的标题、移动动作和页脚。
- [`transfer.rich`](../src/component-examples/transfer-rich.tsx) 带描述的自定义条目。借助第二行说明辨认同名条目。
- [`transfer.status`](../src/component-examples/transfer-status.tsx) 校验警告。比较警告边界和普通列表。
- [`transfer.disabled`](../src/component-examples/transfer-disabled.tsx) 禁用穿梭。尝试选择或移动停用列表内的条目。
- [`transfer.no-selectall`](../src/component-examples/transfer-no-selectall.tsx) 隐藏全选。没有全选入口时逐条选择。
- [`transfer.controlled`](../src/component-examples/transfer-controlled.tsx) 受控目标列表。移动项目，对照外部目标列表。
- [`transfer.table`](../src/component-examples/transfer-table.tsx) 使用 KSF Table 的列表。在表格行中选择条目，再移到另一侧。

### INP-27 · 选项列表 / ListBox

对一组选项提供单选/多选、焦点和键盘选择。

**预研设计，尚未实现**

- 材质结构　高亮行和已选标记分别表达焦点与选择。
- 状态与动作　上下移动焦点，确认更改选择，支持长列表定位。
- 中断与边界　取消保留原值，跳过禁用行。

待实现。没有正式导出或可执行例子。

### INP-29 · 密码输入 / PasswordField

输入密码并切换可见状态。

**设计与验收**

- 材质结构　遮蔽字符和显隐键在同一槽，尾部不挤正文。
- 状态与动作　明确触发才显示原文，保持原生光标。
- 中断与边界　离开敏感场景恢复遮蔽，错误说明不包含原文。

推荐先试 [切换密码可见性](../src/component-examples/password-field-basic.tsx)。切换密码可见性，核对输入是否保留。

- `@ksf/sdk/password-field`。输入密码并切换可见状态。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`password-field.basic`](../src/component-examples/password-field-basic.tsx) 切换密码可见性。切换密码可见性，核对输入是否保留。
- [`password-field.states`](../src/component-examples/password-field-states.tsx) 对照新密码、只读和禁用状态下的显隐入口。对照新密码、只读和禁用状态下的显隐入口。
- [`password-field.sizes`](../src/component-examples/password-field-sizes.tsx) 三种尺寸。对照三种高度下文字与边缘的间距。
- [`password-field.variants`](../src/component-examples/password-field-variants.tsx) 四种外观。比较同一字段在四种背景与描边下的可读性。
- [`password-field.statuses`](../src/component-examples/password-field-statuses.tsx) 校验状态。核对提示文字和字段边界如何共同标出问题。
- [`password-field.controlled`](../src/component-examples/password-field-controlled.tsx) 受控值与外部更新。先改字段，再从外部更新，核对显示值。
- [`password-field.native-form`](../src/component-examples/password-field-native-form.tsx) 原生表单与重置。修改字段后重置表单，核对初始值。
- [`password-field.disabled`](../src/component-examples/password-field-disabled.tsx) 禁用与只读。用 Tab 移动，比较两种状态下的聚焦与编辑限制。
- [`password-field.visibility`](../src/component-examples/password-field-visibility.tsx) 密码显隐切换。在遮蔽与可读状态之间切换。
- [`password-field.controlled-visibility`](../src/component-examples/password-field-controlled-visibility.tsx) 从外部控制显隐。从外部切换明文显示，检查原值是否保留。
- [`password-field.form-autocomplete`](../src/component-examples/password-field-form-autocomplete.tsx) 密码表单与浏览器填充。查看密码字段的表单名称与自动填充属性。

### INP-30 · 提及输入 / Mentions

在多行输入中选择与插入提及项。

**设计与验收**

- 材质结构　候选紧贴插入位置，已确认对象区别于纯文本。
- 状态与动作　触发字符定位候选，确认后补完整对象。
- 中断与边界　Esc 只退候选，输入法与文本选择仍有效。

推荐先试 [输入提及前缀](../src/component-examples/mentions-basic.tsx)。输入提及前缀，选取一个候选人。

- `@ksf/sdk/mentions`。在多行输入中选择与插入提及项。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 远程请求与权限由应用管理；自定义分隔符和跨块富文本提及暂未覆盖。

- [`mentions.basic`](../src/component-examples/mentions-basic.tsx) 输入提及前缀。输入提及前缀，选取一个候选人。
- [`mentions.states`](../src/component-examples/mentions-states.tsx) 用指定前缀触发建议。用指定前缀触发建议，比较停用字段。
- [`mentions.sizes`](../src/component-examples/mentions-sizes.tsx) 三种尺寸。对照三种高度下文字与边缘的间距。
- [`mentions.variants`](../src/component-examples/mentions-variants.tsx) 四种外观。比较同一字段在四种背景与描边下的可读性。
- [`mentions.status`](../src/component-examples/mentions-status.tsx) 错误与警告。区分必须修正的错误与可继续的提醒。
- [`mentions.disabled`](../src/component-examples/mentions-disabled.tsx) 禁用与初始值。检查停用时能否读到已填内容。
- [`mentions.controlled`](../src/component-examples/mentions-controlled.tsx) 受控选择与外部清空。选中一项后从外部清空，核对选中区。
- [`mentions.prefix`](../src/component-examples/mentions-prefix.tsx) 自定义提及前缀。输入自定义前缀，查看触发位置。
- [`mentions.rich`](../src/component-examples/mentions-rich.tsx) 自定义建议内容。从带补充信息的候选中选人。
- [`mentions.dynamic`](../src/component-examples/mentions-dynamic.tsx) 动态切换建议。改变条件，观察候选名单变化。
- [`mentions.count`](../src/component-examples/mentions-count.tsx) 计数与自适应高度。连续换行并插入提及，核对字数与高度。

### INP-32 · 转账跟踪组合 / CurrencyTransfer

转账跟踪组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　收付双方、金额和进度路径分层。
- 状态与动作　处理步骤按实际状态更新，金额始终可读。
- 中断与边界　失败保留凭据与原因，不自动发起第二次操作。

推荐先试 [转账步骤、换汇与参考编号](../src/component-examples/kokonut-currency-transfer.tsx)。修改金额后核对汇率和收款数值。 仅使用本地数据，不发送请求。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 组合只展示本地虚构数据；实际金融、预订、日历和航班服务由应用接入。

- [`kokonut.currency-transfer`](../src/component-examples/kokonut-currency-transfer.tsx) 转账步骤、换汇与参考编号。修改金额后核对汇率和收款数值。 仅使用本地数据，不发送请求。
- [`kokonut.currency-transfer-states`](../src/component-examples/kokonut-currency-transfer-states.tsx) 失败及重新演示。模拟转账失败后重新演示，不发生实际扣款。

### INP-34 · 液态滑块 / LiquidSlider

液态滑块，参考Kokonut免费组件并沿KSF接口接入。

**设计与验收**

- 材质结构　水柱为容器，液面有随值移动的凸起抓手，只读时隐藏。
- 状态与动作　拖动带动液面起伏与数字，停止后波动衰减。
- 中断与边界　反拖立即接管，减少动态时用静止液面。

推荐先试 [玻璃容器、液面与气泡](../src/component-examples/kokonut-liquid-slider.tsx)。改变数值，观察液面与气泡回稳。

- `@ksf/sdk/liquid-slider`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.liquid-slider`](../src/component-examples/kokonut-liquid-slider.tsx) 玻璃容器、液面与气泡。改变数值，观察液面与气泡回稳。
- [`kokonut.liquid-slider-states`](../src/component-examples/kokonut-liquid-slider-states.tsx) 只读与键盘边界。用键盘操作只读轨道，检查液面维持原值。

### INP-35 · 签名板 / SignaturePad

签名板，参考Kokonut免费组件并沿KSF接口接入。

**设计与验收**

- 材质结构　纸质签写区，操作区独立于落笔面。
- 状态与动作　按真实轨迹落墨，抬笔终止当前线段。
- 中断与边界　取消捕获不跨笔连线，清除后可重写。

推荐先试 [弹簧笔尖、速度笔宽与逆向擦除](../src/component-examples/kokonut-signature-pad.tsx)。固定步长笔尖物理、两端收笔、撤销与逆向擦除；支持受控笔画与SVG结果。

- `@ksf/sdk/signature-pad`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.signature-pad`](../src/component-examples/kokonut-signature-pad.tsx) 弹簧笔尖、速度笔宽与逆向擦除。固定步长笔尖物理、两端收笔、撤销与逆向擦除；支持受控笔画与SVG结果。
- [`kokonut.signature-pad-states`](../src/component-examples/kokonut-signature-pad-states.tsx) 导入签名与只读。只读时仍绘制传入笔画，停止交互和持续动画。

### INP-36 · 拉绳开关 / PullSwitch

拉绳开关，参考Kokonut免费组件并沿KSF接口接入。

**设计与验收**

- 材质结构　独立灯腔、绳结和暗面文字，灯光自定明暗。
- 状态与动作　下拉产生张力，越过触发点切灯，绳子自然回落。
- 中断与边界　提前放手不误切换，键盘可操作，明暗字色同步改变。

推荐先试 [拉绳约束、摆动与台灯切换](../src/component-examples/kokonut-pull-cord.tsx)。真实绳段约束、拉动阻力和释放摆动；键盘有等价切换。

- `@ksf/sdk/pull-switch`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.pull-cord`](../src/component-examples/kokonut-pull-cord.tsx) 拉绳约束、摆动与台灯切换。真实绳段约束、拉动阻力和释放摆动；键盘有等价切换。
- [`kokonut.pull-cord-states`](../src/component-examples/kokonut-pull-cord-states.tsx) 锁定开启与关闭。禁用时保留灯光状态并停止拉绳交互。

### INP-38 · 头像选择 / AvatarPicker

头像选择，参考Kokonut免费组件并沿KSF接口接入。

**设计与验收**

- 材质结构　头像选项平铺，显示名内凹，继续键凸起。
- 状态与动作　选中图移到当前位，其他图避让。
- 中断与边界　关闭保持最后确认的对象，加载失败显示替代标识。

推荐先试 [人像生成、硬币旋转与眼神跟随](../src/component-examples/kokonut-avatar-picker.tsx)。按姓名与变体生成SVG人像；厚度、惯性、眨眼及视线保留。

- `@ksf/sdk/avatar-picker`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.avatar-picker`](../src/component-examples/kokonut-avatar-picker.tsx) 人像生成、硬币旋转与眼神跟随。按姓名与变体生成SVG人像；厚度、惯性、眨眼及视线保留。
- [`kokonut.avatar-picker-states`](../src/component-examples/kokonut-avatar-picker-states.tsx) 禁用与短名称。比较锁定头像与名称过短时的反馈。

### INP-41 · 座位选择 / SeatMap

座位选择，参考Kokonut免费组件并沿KSF接口接入。

**设计与验收**

- 材质结构　座位、过道和区域方向清楚，保留空隙。
- 状态与动作　点选后座位本身与汇总同步，已占不可选。
- 中断与边界　取消选择恢复空座，状态冲突重新核对数量。

推荐先试 [分区价格、通道与连续选座](../src/component-examples/kokonut-seat-map.tsx)。选择相邻座位，核对区域与合计价格。

- `@ksf/sdk/seat-map`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.seat-map`](../src/component-examples/kokonut-seat-map.tsx) 分区价格、通道与连续选座。选择相邻座位，核对区域与合计价格。
- [`kokonut.seat-map-states`](../src/component-examples/kokonut-seat-map-states.tsx) 查看只读座位的状态。查看只读座位的状态，已选项目不会因点击改变。

### INP-42 · 金额键盘 / AmountPad

金额键盘，参考Kokonut免费组件并沿KSF接口接入。

**设计与验收**

- 材质结构　金额为平面等宽读数，数字、小数点和退格为独立凸键。
- 状态与动作　按键只推动变化位，小数点位置稳定。
- 中断与边界　退格逐位撤回，达到精度限制后不再写入。

推荐先试 [金额键盘、预设与逐位动画](../src/component-examples/kokonut-amount-pad.tsx)。数字随逗号位移、超额回弹与确认反馈；业务执行由应用负责。

- `@ksf/sdk/amount-pad`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 实际转账、账户校验和持久化由应用接入。

- [`kokonut.amount-pad`](../src/component-examples/kokonut-amount-pad.tsx) 金额键盘、预设与逐位动画。数字随逗号位移、超额回弹与确认反馈；业务执行由应用负责。
- [`kokonut.amount-pad-states`](../src/component-examples/kokonut-amount-pad-states.tsx) 锁定金额与最大值。最大值与禁用不依赖实际余额查询。

### INP-45 · 小费选择组合 / TipSelector

小费选择组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　可拨动的刻度尺内凹，固定指针明确，金额平放。
- 状态与动作　切换档位同步更新小费及合计。
- 中断与边界　回到自定义可继续编辑，非法值不提交。

推荐先试 [小费刻度带、吸附与自定义](../src/component-examples/kokonut-tip-selector.tsx)。滑动刻度，再输入自定义金额核对总数。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 组合只展示本地虚构数据；实际金融、预订、日历和航班服务由应用接入。

- [`kokonut.tip-selector`](../src/component-examples/kokonut-tip-selector.tsx) 小费刻度带、吸附与自定义。滑动刻度，再输入自定义金额核对总数。
- [`kokonut.tip-selector-states`](../src/component-examples/kokonut-tip-selector-states.tsx) 整数账单。滑动刻度，再输入自定义金额核对总数。

### INP-46 · 上车点组合 / LocationPicker

上车点组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　地图为底，定位钉与当前地址卡分层。
- 状态与动作　移动定位或改选目的地时只更新关联地址。
- 中断与边界　取消恢复原地点，定位失败仍能手动改选。

推荐先试 [固定图钉、惯性平移与路边吸附](../src/component-examples/kokonut-location-picker.tsx)。平移地图，检查固定图钉下的地址。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 示例不连接支付、邮件、日历、定位、订单、代码执行或人工客服；接入真实服务必须由应用实现。

- [`kokonut.location-picker`](../src/component-examples/kokonut-location-picker.tsx) 固定图钉、惯性平移与路边吸附。平移地图，检查固定图钉下的地址。
- [`kokonut.location-picker-states`](../src/component-examples/kokonut-location-picker-states.tsx) 地址不可用与本地重试。平移地图，检查固定图钉下的地址。

### INP-26 · 行内编辑 / Editable

普通文本的编辑、校验及保存反馈。

**设计与验收**

- 材质结构　只在编辑时出现内槽，行高尽量稳定。
- 状态与动作　激活切入编辑，确定后回到正文并反馈修改。
- 中断与边界　Esc 保留原值，提交失败保留草稿。

推荐先试 [文本编辑与保存](../src/component-examples/editable-basic.tsx)。普通编辑接口，保存由应用处理。

- `@ksf/sdk/editable`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`editable.basic`](../src/component-examples/editable-basic.tsx) 文本编辑与保存。普通编辑接口，保存由应用处理。

## 日期与时间

当天、已选、范围端点、禁用和焦点各有形状或文字。入口与同档字段等高。日期与时间的内键命中至少 24，选择与清除不能同时截获指针。核对本地时区和跨月范围。

### INP-11 · 日期选择 / DatePicker

选择日期或日期范围，表达本地化与日期限制。

**设计与验收**

- 材质结构　内凹日期槽连接纸质月历，起止端有区分。
- 状态与动作　翻月保留星期基线，选择范围时预览中间日期。
- 中断与边界　取消不写入未完成范围，越界日期不可选。

推荐先试 [基础用法与组合](../src/component-examples/date-picker-basic.tsx)。日期字符串、事件与常见组合。

- `@ksf/sdk/date-picker`。选择日期或日期范围，表达本地化与日期限制。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 周／月／季度／年专用选择器和多区间后续评估；日期时间与起止日期采用KSF组件组合。

- [`date-picker.basic`](../src/component-examples/date-picker-basic.tsx) 基础用法与组合。日期字符串、事件与常见组合。
- [`date-picker.states`](../src/component-examples/date-picker-states.tsx) 范围、禁用与重置。日期边界与字段状态。
- [`date-picker.sizes`](../src/component-examples/date-picker-sizes.tsx) 三种尺寸。对照三种高度下文字与边缘的间距。
- [`date-picker.variants`](../src/component-examples/date-picker-variants.tsx) 四种外观。比较同一字段在四种背景与描边下的可读性。
- [`date-picker.status`](../src/component-examples/date-picker-status.tsx) 校验状态。核对提示文字和字段边界如何共同标出问题。
- [`date-picker.disabled`](../src/component-examples/date-picker-disabled.tsx) 禁用与只读。用 Tab 移动，比较两种状态下的聚焦与编辑限制。
- [`date-picker.controlled`](../src/component-examples/date-picker-controlled.tsx) 受控值与清空。改变选择，再清空并检查外部取值。
- [`date-picker.bounds`](../src/component-examples/date-picker-bounds.tsx) 可选范围。检查起点、终点及范围外的选项。
- [`date-picker.form`](../src/component-examples/date-picker-form.tsx) 原生表单与重置。修改字段后重置表单，核对初始值。
- [`date-picker.range`](../src/component-examples/date-picker-range.tsx) 起止日期与相互约束。先修改起点，再检查终点的可选范围。
- [`date-picker.weekends`](../src/component-examples/date-picker-weekends.tsx) 禁选周末。尝试选择周末，再选一个工作日。
- [`date-picker.datetime`](../src/component-examples/date-picker-datetime.tsx) 日期与时间组合。依次选择日期和时间，核对组合后的值。
- [`date-picker.range-draft`](../src/component-examples/date-picker-range-draft.tsx) 跨月范围与取消草稿。跨月范围与取消草稿；预览、用法和Agent查询读取同一份KSF代码。

### INP-12 · 时间选择 / TimePicker

选择时间或时间范围，支持适合业务的精度。

**设计与验收**

- 材质结构　小时、分钟和时段各有读数窗口。
- 状态与动作　滚轮余程带动边齿，停止时逐列吸附，键盘可精调。
- 中断与边界　重新拖动先接管余速，Esc 取消后读数回稳。

推荐先试 [惯性调时](../src/component-examples/time-picker-refraction.tsx)。慢拖分钟后松手，再快速上划比较滚轮惯性。

- `@ksf/sdk/time-picker`。选择时间或时间范围，支持适合业务的精度。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 12小时AM/PM、毫秒与自定义禁用时间函数后续评估；时间范围用两个TimePicker组合。

- [`time-picker.basic`](../src/component-examples/time-picker-basic.tsx) 基础用法与组合。日期字符串、事件与常见组合。
- [`time-picker.states`](../src/component-examples/time-picker-states.tsx) 范围、禁用与重置。日期边界与字段状态。
- [`time-picker.sizes`](../src/component-examples/time-picker-sizes.tsx) 三种尺寸。对照三种高度下文字与边缘的间距。
- [`time-picker.variants`](../src/component-examples/time-picker-variants.tsx) 四种外观。比较同一字段在四种背景与描边下的可读性。
- [`time-picker.status`](../src/component-examples/time-picker-status.tsx) 校验状态。核对提示文字和字段边界如何共同标出问题。
- [`time-picker.disabled`](../src/component-examples/time-picker-disabled.tsx) 禁用与只读。用 Tab 移动，比较两种状态下的聚焦与编辑限制。
- [`time-picker.controlled`](../src/component-examples/time-picker-controlled.tsx) 受控值与清空。改变选择，再清空并检查外部取值。
- [`time-picker.bounds`](../src/component-examples/time-picker-bounds.tsx) 可选范围。检查起点、终点及范围外的选项。
- [`time-picker.form`](../src/component-examples/time-picker-form.tsx) 原生表单与重置。修改字段后重置表单，核对初始值。
- [`time-picker.seconds`](../src/component-examples/time-picker-seconds.tsx) 秒与步长。改变秒数，检查每次增加的单位。
- [`time-picker.range`](../src/component-examples/time-picker-range.tsx) 原生时间区间。比较开始和结束时间的取值。
- [`time-picker.now`](../src/component-examples/time-picker-now.tsx) 外部设置当前时间。使用外部按钮填入当前时间。
- [`time-picker.confirmation`](../src/component-examples/time-picker-confirmation.tsx) 分钟进位与确认。在 14:59 试一下点选与拖动的区别，按 Esc 撤销草稿。
- [`time-picker.direct`](../src/component-examples/time-picker-direct.tsx) 步长与直接提交。步长与直接提交；预览、用法和Agent查询读取同一份KSF代码。
- [`time-picker.refraction`](../src/component-examples/time-picker-refraction.tsx) 惯性调时。慢拖分钟后松手，再快速上划比较滚轮惯性。

### INP-28 · 内联日历 / Calendar

在页面内持续呈现日期网格并选择日期。

**设计与验收**

- 材质结构　叠边月纸，今日标记与蓝色选日分开。
- 状态与动作　翻页时日期区移动，表头稳定，改期同时更新所属项目。
- 中断与边界　反向翻月接续当前姿态，取消不改变提交日期。

推荐先试 [换月与日期定位](../src/component-examples/calendar-refraction.tsx)。选择带标记的日期，再连续切换月份。

- `@ksf/sdk/calendar`。在页面内持续呈现日期网格并选择日期。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 拖选区间、农历和跨年业务排程后续评估。

- [`calendar.basic`](../src/component-examples/calendar-basic.tsx) 基础用法与组合。日期字符串、事件与常见组合。
- [`calendar.states`](../src/component-examples/calendar-states.tsx) 范围、禁用与重置。日期边界与字段状态。
- [`calendar.weekstart`](../src/component-examples/calendar-weekstart.tsx) 从周日或周一开始。改变每周起始日，检查日期在列间的移动。
- [`calendar.bounds`](../src/component-examples/calendar-bounds.tsx) 限定月份内日期。尝试选择范围外的日期。
- [`calendar.events`](../src/component-examples/calendar-events.tsx) 日期内显示日程。在日期格内查找有安排的日子。
- [`calendar.disabled`](../src/component-examples/calendar-disabled.tsx) 禁用日历。尝试切换禁用日历的日期。
- [`calendar.custom-day`](../src/component-examples/calendar-custom-day.tsx) 自定义日期内容。区分日期数字与调用方提供的附加内容。
- [`calendar.controlled`](../src/component-examples/calendar-controlled.tsx) 受控月份与选中日期。翻月后选择日期，核对当前月份和实际选中日。
- [`calendar.mini`](../src/component-examples/calendar-mini.tsx) 迷你日历。迷你日历；预览、用法和Agent查询读取同一份KSF代码。
- [`calendar.year`](../src/component-examples/calendar-year.tsx) 年内月份与视图切换。年内月份与视图切换；预览、用法和Agent查询读取同一份KSF代码。
- [`calendar.refraction`](../src/component-examples/calendar-refraction.tsx) 换月与日期定位。选择带标记的日期，再连续切换月份。

### INP-39 · 跨时区会议组合 / TimezonePlanner

跨时区会议组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　时间与城市平放，调节时长的加减键凸起。
- 状态与动作　移动同一时间点时各地区共同换算。
- 中断与边界　撤回候选保留原预约，夏令时以业务时区为准。

推荐先试 [多时区工作环与会议拨盘](../src/component-examples/kokonut-timezone-planner.tsx)。拖动会议时段，核对不同时区的工作时间。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 组合只展示本地虚构数据；实际金融、预订、日历和航班服务由应用接入。

- [`kokonut.timezone-planner`](../src/component-examples/kokonut-timezone-planner.tsx) 多时区工作环与会议拨盘。拖动会议时段，核对不同时区的工作时间。
- [`kokonut.timezone-planner-states`](../src/component-examples/kokonut-timezone-planner-states.tsx) 跨日会议。拖动会议时段，核对不同时区的工作时间。

### INP-43 · 住宿日期组合 / StayPicker

住宿日期组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　入住与离店端点压住连续日期带。
- 状态与动作　先定入住，再预览夜数和离店日。
- 中断与边界　重选起点清除不兼容区间，禁用日期保持可辨。

推荐先试 [价格日历、连续入住与售罄边界](../src/component-examples/kokonut-stay-picker.tsx)。选择连续的入住日期，尝试跨过售罄日。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 组合只展示本地虚构数据；实际金融、预订、日历和航班服务由应用接入。

- [`kokonut.stay-picker`](../src/component-examples/kokonut-stay-picker.tsx) 价格日历、连续入住与售罄边界。选择连续的入住日期，尝试跨过售罄日。
- [`kokonut.stay-picker-states`](../src/component-examples/kokonut-stay-picker-states.tsx) 售罄日期。选择连续的入住日期，尝试跨过售罄日。

### INP-44 · 会议时段组合 / SlotPicker

会议时段组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　可约时段在日期下方分组，时区外显。
- 状态与动作　选日期更新时段，确认前保留完整摘要。
- 中断与边界　更改日期撤销失效时段，未确认不创建会议。

推荐先试 [空闲时段、拖动与会议时长](../src/component-examples/kokonut-slot-picker.tsx)。拖动会议区间，核对时长与空闲时间。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 组合只展示本地虚构数据；实际金融、预订、日历和航班服务由应用接入。

- [`kokonut.slot-picker`](../src/component-examples/kokonut-slot-picker.tsx) 空闲时段、拖动与会议时长。拖动会议区间，核对时长与空闲时间。
- [`kokonut.slot-picker-states`](../src/component-examples/kokonut-slot-picker-states.tsx) 全天忙碌。拖动会议区间，核对时长与空闲时间。

## 表单组织与校验

标签常显，校验放字段下。短表单默认 L，密集编辑可整排 M 或 S。失败保留原值，结果未知先核对。保存期间保持取消和草稿规则清晰。

### FRM-01 · 表单 / Form

组织字段、校验时机、提交及重置过程。

**设计与验收**

- 材质结构　白色主面，输入槽、说明与操作行分层。
- 状态与动作　按文档顺序聚焦，提交只显示一个进行状态。
- 中断与边界　校验失败展示原因，保留其他字段与草稿。

推荐先试 [基础组织与使用](../src/component-examples/form-basic.tsx)。真实字段、事件与原生语义。

- `@ksf/sdk/form`。组织字段、校验时机、提交及重置过程。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 嵌套动态数组、跨表单共享上下文和schema驱动渲染后续评估；简单动态字段与字段依赖由应用组合。

- [`form.basic`](../src/component-examples/form-basic.tsx) 基础组织与使用。真实字段、事件与原生语义。
- [`form.states`](../src/component-examples/form-states.tsx) 状态与职责边界。错误、异步、禁用或应用回调。
- [`form.layouts`](../src/component-examples/form-layouts.tsx) 纵向与行内布局。比较竖排字段与同一行中的标签位置。
- [`form.validation`](../src/component-examples/form-validation.tsx) 本地校验与字段反馈。输入不合规的值，再修正并查看字段提示。
- [`form.async`](../src/component-examples/form-async.tsx) 异步校验与取消过期结果。快速改写输入，检查旧的模拟结果不会覆盖新值。
- [`form.dependency`](../src/component-examples/form-dependency.tsx) 字段依赖与条件显示。修改前置字段，查看关联字段何时出现。
- [`form.dynamic`](../src/component-examples/form-dynamic.tsx) 动态字段行。添加两行后删除一行，核对余下的数据。
- [`form.disabled`](../src/component-examples/form-disabled.tsx) 整表禁用。停用整表，检查子控件是否仍能编辑。
- [`form.failure`](../src/component-examples/form-failure.tsx) 提交加载、失败与重试。模拟提交失败后保留输入，再试一次。
- [`form.controls`](../src/component-examples/form-controls.tsx) 多种控件与原生数据。填写不同类型的字段，检查原生表单值。

### FRM-02 · 表单字段 / Field

关联标签、必填说明、帮助文字、输入和字段错误。

**设计与验收**

- 材质结构　字段标签与说明平放，内部输入控件提供凹槽。
- 状态与动作　聚焦亮边与校验状态分离，必填含义明确。
- 中断与边界　修复后撤下对应错误，保留帮助和输入关联。

推荐先试 [基础组织与使用](../src/component-examples/field-basic.tsx)。真实字段、事件与原生语义。

- `@ksf/sdk/field`。关联标签、必填说明、帮助文字、输入和字段错误。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`field.basic`](../src/component-examples/field-basic.tsx) 基础组织与使用。真实字段、事件与原生语义。
- [`field.states`](../src/component-examples/field-states.tsx) 状态与职责边界。错误、异步、禁用或应用回调。
- [`field.required`](../src/component-examples/field-required.tsx) 必填、帮助与关联。比较必填标记、标签与辅助说明。
- [`field.errors`](../src/component-examples/field-errors.tsx) 即时错误与恢复。输入无效值后修正，观察错误提示消失。
- [`field.native`](../src/component-examples/field-native.tsx) 关联原生控件。点击标签，检查原生输入框是否获得焦点。
- [`field.composition`](../src/component-examples/field-composition.tsx) 字段布局与提示组合。比较标签与提示分别位于何处。

### FRM-03 · 错误摘要 / ErrorSummary

集中列出表单错误，并能定位到相应字段。

**设计与验收**

- 材质结构　短红线绑定错误标题与具体字段链接。
- 状态与动作　提交失败集中列出问题，激活后定位首个目标。
- 中断与边界　仅移除已解决问题，空时回收摘要。

推荐先试 [基础组织与使用](../src/component-examples/error-summary-basic.tsx)。真实字段、事件与原生语义。

- `@ksf/sdk/error-summary`。集中列出表单错误，并能定位到相应字段。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`error-summary.basic`](../src/component-examples/error-summary-basic.tsx) 基础组织与使用。真实字段、事件与原生语义。
- [`error-summary.states`](../src/component-examples/error-summary-states.tsx) 状态与职责边界。错误、异步、禁用或应用回调。
- [`error-summary.navigate`](../src/component-examples/error-summary-navigate.tsx) 点击摘要定位字段。点击一条错误，将焦点带回相应字段。
- [`error-summary.dynamic`](../src/component-examples/error-summary-dynamic.tsx) 校验后显示、修正后移除。触发校验后逐项修正，查看摘要缩短。
- [`error-summary.custom`](../src/component-examples/error-summary-custom.tsx) 自定义摘要导航回调。选择摘要项，查看应用收到的定位请求。

### FRM-04 · 字段组 / Fieldset

用组标题和说明把相关字段组成一组。

**设计与验收**

- 材质结构　细边与小标题建立逻辑分区。
- 状态与动作　同档字段等高，窄窗上下排列，禁用按组传播。
- 中断与边界　切换状态不重置已输入数据。

推荐先试 [基础组织与使用](../src/component-examples/fieldset-basic.tsx)。真实字段、事件与原生语义。

- `@ksf/sdk/fieldset`。用组标题和说明把相关字段组成一组。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`fieldset.basic`](../src/component-examples/fieldset-basic.tsx) 基础组织与使用。真实字段、事件与原生语义。
- [`fieldset.states`](../src/component-examples/fieldset-states.tsx) 状态与职责边界。错误、异步、禁用或应用回调。
- [`fieldset.disabled`](../src/component-examples/fieldset-disabled.tsx) 整组禁用。禁用字段组，核对组内控件的响应。
- [`fieldset.nested`](../src/component-examples/fieldset-nested.tsx) 嵌套字段组。沿标题辨认内外两组字段。
- [`fieldset.description`](../src/component-examples/fieldset-description.tsx) 分组说明。查看说明如何解释整组字段。

### FRM-05 · 付款字段组合 / PaymentFields

付款字段组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　卡号、有效期与安全码共享输入槽，支付键独立凸起。
- 状态与动作　格式化跟随输入，焦点移动保留卡号结构。
- 中断与边界　更正单项不清空其他字段，敏感数据不进入错误文案。

推荐先试 [卡号分组、末四位折叠与测试卡](../src/component-examples/kokonut-card-field.tsx)。只用示例卡号，检查分组、末四位和模拟提交。 仅使用本地数据，不发送请求。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 组合只展示本地虚构数据；实际金融、预订、日历和航班服务由应用接入。

- [`kokonut.card-field`](../src/component-examples/kokonut-card-field.tsx) 卡号分组、末四位折叠与测试卡。只用示例卡号，检查分组、末四位和模拟提交。 仅使用本地数据，不发送请求。
- [`kokonut.card-field-states`](../src/component-examples/kokonut-card-field-states.tsx) 模拟拒付、保留与重试。只用示例卡号，检查分组、末四位和模拟提交。 仅使用本地数据，不发送请求。

## 导航与定位

书布分组线与行内悬停分离，当前项有独立形状与文字。展开、焦点和选中各自表意。窄窗保留标题与返回入口，展开后滚到原路径。

### NAV-01 · 标签页 / Tabs

在同层相关内容面板之间切换并管理焦点。

**设计与验收**

- 材质结构　纸签与短织带共基线，当前标题有清晰墨色。
- 状态与动作　切换时织带追随目标，内容由稳定键定位。
- 中断与边界　快速反向不排队，关闭后焦点交给相邻仍在的页。

推荐先试 [连续切换](../src/component-examples/tabs-refraction.tsx)。快速跨项切换，观察指示线的前后两端。

- `@ksf/sdk/tabs`。在同层相关内容面板之间切换并管理焦点。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 拖动排序、更多菜单与固定页签后续评估。

- [`tabs.basic`](../src/component-examples/tabs-basic.tsx) 基础导航与业务状态。真实可操作的导航与回调。
- [`tabs.states`](../src/component-examples/tabs-states.tsx) 变体与边界。紧凑、禁用、独立容器或可编辑状态。
- [`tabs.disabled`](../src/component-examples/tabs-disabled.tsx) 禁用页签。用方向键移动，跳过不可选页签。
- [`tabs.alignment`](../src/component-examples/tabs-alignment.tsx) 页签对齐。比较页签在可用宽度中的起始位置。
- [`tabs.icons`](../src/component-examples/tabs-icons.tsx) 图标页签。沿图标与名称定位页面。
- [`tabs.indicator`](../src/component-examples/tabs-indicator.tsx) 自定义选中指示。切换页签，观察指示条停在哪里。
- [`tabs.overflow`](../src/component-examples/tabs-overflow.tsx) 大量页签与横向滚动。横向滚动后选择末尾的页签。
- [`tabs.extra`](../src/component-examples/tabs-extra.tsx) 附加操作。比较页签切换与右侧独立操作。
- [`tabs.sizes`](../src/component-examples/tabs-sizes.tsx) 页签尺寸。对照不同高度的文字与点击范围。
- [`tabs.placements`](../src/component-examples/tabs-placements.tsx) 四个放置位置。比较上下左右四个方向的页签和内容区。
- [`tabs.card`](../src/component-examples/tabs-card.tsx) 卡片式页签。观察当前卡片与内容区如何相接。
- [`tabs.editable`](../src/component-examples/tabs-editable.tsx) 添加与关闭页签。新增一页再关闭，检查当前项。
- [`tabs.custom-add`](../src/component-examples/tabs-custom-add.tsx) 自定义新增入口。从指定入口添加新标签页。
- [`tabs.custom-bar`](../src/component-examples/tabs-custom-bar.tsx) 自定义页签条容器。检查外层容器改变后页签仍可切换。
- [`tabs.draggable`](../src/component-examples/tabs-draggable.tsx) 拖动重排页签。拖动页签调整顺序，核对所选内容。
- [`tabs.preserve`](../src/component-examples/tabs-preserve.tsx) 隐藏内容与卸载策略。在页面间往返，比较内部状态是否保留。
- [`kokonut.smooth-tab`](../src/component-examples/kokonut-smooth-tab.tsx) 拖动同一轨道中的内容。拖动同一轨道中的内容，观察指示条跟随。
- [`kokonut.smooth-tab-states`](../src/component-examples/kokonut-smooth-tab-states.tsx) 拒绝切换与空页签。尝试切换被调用方拒绝的页面，再查看空列表。
- [`tabs.refraction`](../src/component-examples/tabs-refraction.tsx) 连续切换。快速跨项切换，观察指示线的前后两端。

### NAV-02 · 面包屑 / Breadcrumb

表达当前位置及可返回的上级层级。

**设计与验收**

- 材质结构　轻墨分隔，当前位置用正文字重。
- 状态与动作　长路径压缩中段，末级和可返回入口可辨。
- 中断与边界　收起更多后回到原入口。

推荐先试 [基础导航与业务状态](../src/component-examples/breadcrumb-basic.tsx)。真实可操作的导航与回调。

- `@ksf/sdk/breadcrumb`。表达当前位置及可返回的上级层级。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`breadcrumb.basic`](../src/component-examples/breadcrumb-basic.tsx) 基础导航与业务状态。真实可操作的导航与回调。
- [`breadcrumb.states`](../src/component-examples/breadcrumb-states.tsx) 变体与边界。紧凑、禁用、独立容器或可编辑状态。
- [`breadcrumb.icons`](../src/component-examples/breadcrumb-icons.tsx) 图标面包屑。通过图标辨认上级入口。
- [`breadcrumb.parameters`](../src/component-examples/breadcrumb-parameters.tsx) 应用状态生成路径。改变应用状态，核对路径随之更新。
- [`breadcrumb.separators`](../src/component-examples/breadcrumb-separators.tsx) 自定义分隔符。比较不同路径分隔符的可读性。
- [`breadcrumb.dropdown`](../src/component-examples/breadcrumb-dropdown.tsx) 面包屑与下拉菜单。展开中间层级，切换同级目的地。
- [`breadcrumb.native-style`](../src/component-examples/breadcrumb-native-style.tsx) 自定义容器样式。在自定义容器内沿路径返回。

### NAV-03 · 导航列表 / NavigationList

组织应用内部侧栏或目录的分组、链接与当前位置。

**设计与验收**

- 材质结构　纵栏用群青书布配瓷白标签，横排留细线。
- 状态与动作　当前页直接反色，展开分组时层级缩进同步。
- 中断与边界　折叠后焦点回可见父项，已选和悬停明确区分。

推荐先试 [基础导航与业务状态](../src/component-examples/navigation-list-basic.tsx)。真实可操作的导航与回调。

- `@ksf/sdk/navigation-list`。组织应用内部侧栏或目录的分组、链接与当前位置。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 横向溢出收纳后续评估；水平菜单与悬浮子菜单已沿KSF菜单底座实现。

- [`navigation-list.basic`](../src/component-examples/navigation-list-basic.tsx) 基础导航与业务状态。真实可操作的导航与回调。
- [`navigation-list.states`](../src/component-examples/navigation-list-states.tsx) 变体与边界。紧凑、禁用、独立容器或可编辑状态。
- [`navigation-list.horizontal`](../src/component-examples/navigation-list-horizontal.tsx) 横向导航与窗口内子菜单。打开横向导航的子项，观察面板边界。
- [`navigation-list.inline`](../src/component-examples/navigation-list-inline.tsx) 内嵌多级导航。逐层进入内嵌的下级条目。
- [`navigation-list.collapsed`](../src/component-examples/navigation-list-collapsed.tsx) 折叠与展开。收起导航再展开，检查选中位置。
- [`navigation-list.one-branch`](../src/component-examples/navigation-list-one-branch.tsx) 只展开当前分支。切换父项，检查上一个分支是否合拢。
- [`navigation-list.themes`](../src/component-examples/navigation-list-themes.tsx) 继承浅深主题。切换主题，核对子菜单的配色。
- [`navigation-list.switch-layout`](../src/component-examples/navigation-list-switch-layout.tsx) 切换横向与垂直。切换排列方向，检查选中状态。
- [`navigation-list.controlled-open`](../src/component-examples/navigation-list-controlled-open.tsx) 受控展开分支。通过外部操作展开指定分支。
- [`navigation-list.root-style`](../src/component-examples/navigation-list-root-style.tsx) 自定义边界与背景。对照菜单和周围区域的边缘。
- [`navigation-list.branch-selection`](../src/component-examples/navigation-list-branch-selection.tsx) 父项导航与独立展开。名称与箭头分开操作；受控选择/展开、禁用及纵向、横向、折叠菜单的父项入口。

### NAV-04 · 分页 / Pagination

在分页内容中切换页码或前后页。

**设计与验收**

- 材质结构　稳定数字基线与钴蓝当前页，两端是方向键。
- 状态与动作　换页时选中面滑到新数位，页数变化同步修正范围。
- 中断与边界　首尾停止越界，连续跳转只保留最后请求。

推荐先试 [页码跟随](../src/component-examples/pagination-refraction.tsx)。沿页码移动鼠标，点击后立即反向翻页。

- `@ksf/sdk/pagination`。在分页内容中切换页码或前后页。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`pagination.basic`](../src/component-examples/pagination-basic.tsx) 基础导航与业务状态。真实可操作的导航与回调。
- [`pagination.states`](../src/component-examples/pagination-states.tsx) 变体与边界。紧凑、禁用、独立容器或可编辑状态。
- [`pagination.alignments`](../src/component-examples/pagination-alignments.tsx) 起始居中与末尾对齐。对比页码组在整行中的位置。
- [`pagination.many-pages`](../src/component-examples/pagination-many-pages.tsx) 较多页码。跳到中间和末尾，检查省略的页码。
- [`pagination.page-size`](../src/component-examples/pagination-page-size.tsx) 切换每页条数。改变页容量，核对页数和当前页。
- [`pagination.quick-jump`](../src/component-examples/pagination-quick-jump.tsx) 快速跳转。直接输入目标页并确认。
- [`pagination.mini`](../src/component-examples/pagination-mini.tsx) 小尺寸分页。检查紧凑分页的按钮和焦点。
- [`pagination.simple`](../src/component-examples/pagination-simple.tsx) 简洁模式。通过前后按钮逐页阅读。
- [`pagination.controlled`](../src/component-examples/pagination-controlled.tsx) 受控页码。从外部指定页码，对照当前标记。
- [`pagination.total-range`](../src/component-examples/pagination-total-range.tsx) 自定义总数与范围。翻页后核对当前条目范围。
- [`pagination.all-features`](../src/component-examples/pagination-all-features.tsx) 分页能力组合。比较切页、调整页容量与跳页的联动。
- [`pagination.labels`](../src/component-examples/pagination-labels.tsx) 自定义上一页与下一页。核对自定义翻页文案和首尾边界。
- [`pagination.disabled`](../src/component-examples/pagination-disabled.tsx) 禁用与空数据。无数据或停用时检查前后翻页按钮。
- [`pagination.refraction`](../src/component-examples/pagination-refraction.tsx) 页码跟随。沿页码移动鼠标，点击后立即反向翻页。

### NAV-06 · 页内目录 / Anchor

定位长页面的内容章节并标识当前阅读位置。

**设计与验收**

- 材质结构　细长索引轨、短标记与层级标题。
- 状态与动作　滚动越过章节边界时切换归属，不抢阅读焦点。
- 中断与边界　用户主动滚动可中止程序化定位。

推荐先试 [基础导航与业务状态](../src/component-examples/anchor-basic.tsx)。真实可操作的导航与回调。

- `@ksf/sdk/anchor`。定位长页面的内容章节并标识当前阅读位置。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不修改全局hash；支持水平／纵向和激活回调，嵌套自动测量后续评估。

- [`anchor.basic`](../src/component-examples/anchor-basic.tsx) 基础导航与业务状态。真实可操作的导航与回调。
- [`anchor.states`](../src/component-examples/anchor-states.tsx) 变体与边界。紧凑、禁用、独立容器或可编辑状态。
- [`anchor.horizontal`](../src/component-examples/anchor-horizontal.tsx) 水平页内导航。沿水平目录跳到对应段落。
- [`anchor.offset`](../src/component-examples/anchor-offset.tsx) 滚动定位偏移。点击目录，查看标题与顶部的距离。
- [`anchor.active-style`](../src/component-examples/anchor-active-style.tsx) 自定义选中高亮。比较当前项与其余目录项的标记。
- [`anchor.click-event`](../src/component-examples/anchor-click-event.tsx) 点击定位回调。选择目录项，核对传给应用的目标。
- [`anchor.scroll-event`](../src/component-examples/anchor-scroll-event.tsx) 滚动高亮变化。滚动正文，检查当前目录项同步变化。
- [`anchor.static`](../src/component-examples/anchor-static.tsx) 普通内容容器。在局部滚动区内定位，检查外层页面位置。
- [`kokonut.scroll-index`](../src/component-examples/kokonut-scroll-index.tsx) 沿索引滚动定位段落。沿索引滚动定位段落，核对当前项。
- [`kokonut.scroll-index-states`](../src/component-examples/kokonut-scroll-index-states.tsx) 短目录与空目录。查看条目减少后索引的位置。

### NAV-07 · 命令面板 / CommandPalette

通过检索查找并执行应用命令或跳转内容。

**设计与验收**

- 材质结构　检索槽内凹，结果层浮出，命令与快捷键平铺对齐。
- 状态与动作　输入过滤、方向键导航、回车执行当前项。
- 中断与边界　Esc 退出并还焦，组合输入不误执行。

推荐先试 [快速查找命令](../src/component-examples/kokonut-action-search-bar.tsx)。搜索最近使用的命令，用键盘进入分组或回到上一层。

- `@ksf/sdk/command-palette`。固定来源结构、动效、自身交互与所属窗口内资源清理。
- 应用负责状态、数据、动作回调、路由、请求、账号和主题应用。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 业务执行、真实账户与订阅由应用负责；模块不连接外部服务。

- [`kokonut.action-search-bar`](../src/component-examples/kokonut-action-search-bar.tsx) 快速查找命令。搜索最近使用的命令，用键盘进入分组或回到上一层。
- [`kokonut.action-search-bar-states`](../src/component-examples/kokonut-action-search-bar-states.tsx) 命令执行失败。尝试执行命令，检查错误提示与重新选择入口。

### NAV-10 · 团队席位组合 / TeamSelector

选择团队人数，显示头像队列、人数滚动与按席位费用。

**设计与验收**

- 材质结构　人员身份、角色与名额分区，保留人数读数。
- 状态与动作　成员变化联动占用量，达到上限给出说明。
- 中断与边界　撤回邀请恢复名额，失败不假报加入。

推荐先试 [人数、头像队列与费用](../src/component-examples/kokonut-team-selector.tsx)。调整人数，对照头像队列和费用。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.team-selector`](../src/component-examples/kokonut-team-selector.tsx) 人数、头像队列与费用。调整人数，对照头像队列和费用。

### NAV-12 · 账号菜单 / AccountMenu

身份、账号切换、外观偏好、在线状态和长按退出意图；真实会话由应用管理。

**设计与验收**

- 材质结构　身份区与操作区分隔，头像保持视觉中心。
- 状态与动作　打开后突出当前账号，切换后更新身份与可用动作。
- 中断与边界　取消不改账号，退出动作与切换分离。

推荐先试 [切换账户](../src/component-examples/kokonut-profile-dropdown.tsx)。打开菜单查看状态，再切换本地示例账户。

- `@ksf/sdk/account-menu`。固定来源结构、动效、自身交互与所属窗口内资源清理。
- 应用负责状态、数据、动作回调、路由、请求、账号和主题应用。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 业务执行、真实账户与订阅由应用负责；模块不连接外部服务。

- [`kokonut.profile-dropdown`](../src/component-examples/kokonut-profile-dropdown.tsx) 切换账户。打开菜单查看状态，再切换本地示例账户。
- [`kokonut.profile-dropdown-states`](../src/component-examples/kokonut-profile-dropdown-states.tsx) 拒绝切换与空账户。选择另一账户，调用方拒绝后原有身份保持不变。

### NAV-13 · 形变导航 / MorphNavigation

MorphNavigation，参考Kokonut免费组件并沿KSF接口接入。

**设计与验收**

- 材质结构　单一选中面包住当前入口，其他图标安静。
- 状态与动作　沿目标方向改变选中面宽度，标题随空间出现。
- 中断与边界　反向切换不残留两份标题，收起仍能识别当前项。

推荐先试 [拖动预览导航](../src/component-examples/kokonut-morphic-navbar.tsx)。在入口之间拖动，对照预览与最终选中的页面。

- `@ksf/sdk/morph-navigation`。固定来源结构、动效、自身交互与所属窗口内资源清理。
- 应用负责状态、数据、动作回调、路由、请求、账号和主题应用。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 业务执行、真实账户与订阅由应用负责；模块不连接外部服务。

- [`kokonut.morphic-navbar`](../src/component-examples/kokonut-morphic-navbar.tsx) 拖动预览导航。在入口之间拖动，对照预览与最终选中的页面。
- [`kokonut.morphic-navbar-states`](../src/component-examples/kokonut-morphic-navbar-states.tsx) 滚动收起。滚动内容区，观察导航收起时如何保留当前项。

## 数据与内容展示

用行距和细底线组织数据，主文本先于弱说明。排序、展开、筛选复用稳定标识，零结果不可继续编辑已被筛掉的旧选择。按实际数据展示数值，分母范围必须一致。

### DSP-01 · 内容卡片 / Card

以标题、正文和操作区组织一块相关内容。

**设计与验收**

- 材质结构　白纸薄叠边，封面、正文和操作各有基线。
- 状态与动作　可操作卡才在悬停时增加接触影。
- 中断与边界　离开回原高度，卡内命令不连带激活整卡。

推荐先试 [基础呈现与组合](../src/component-examples/card-basic.tsx)。区分卡片标题、正文与附加操作。

- `@ksf/sdk/card`。以标题、正文和操作区组织一块相关内容。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`card.basic`](../src/component-examples/card-basic.tsx) 基础呈现与组合。区分卡片标题、正文与附加操作。
- [`card.states`](../src/component-examples/card-states.tsx) 状态与变体。加载、空值、编辑或其他常见边界。
- [`card.borderless`](../src/component-examples/card-borderless.tsx) 无边框卡片。查看没有外框时内容区的边界。
- [`card.small`](../src/component-examples/card-small.tsx) 小尺寸卡片。对照紧凑卡片的内边距。
- [`card.hover`](../src/component-examples/card-hover.tsx) 可悬停卡片。移入再移出，检查卡片层次。
- [`card.extra`](../src/component-examples/card-extra.tsx) 标题与附加操作。区分标题和右侧独立入口。
- [`card.actions`](../src/component-examples/card-actions.tsx) 底部操作组。从底部操作区选择命令。
- [`card.footer`](../src/component-examples/card-footer.tsx) 页脚与说明。核对正文与补充说明的层次。
- [`card.cover`](../src/component-examples/card-cover.tsx) 封面、头像与摘要。本地封面、头像与Meta摘要、操作槽。
- [`card.loading`](../src/component-examples/card-loading.tsx) 加载前后切换。从占位切到内容，查看布局变化。
- [`card.nested`](../src/component-examples/card-nested.tsx) 嵌套与网格卡片。内嵌卡片与7格连排网格，含关闭悬停的格子。
- [`card.tabs`](../src/component-examples/card-tabs.tsx) 与 KSF Tabs 组合。头部导航与正文外部tabpanel，原生ID相互对应，受控状态、键盘和焦点。

### DSP-02 · 列表 / List

展示重复条目、辅助信息和条目操作。

**设计与验收**

- 材质结构　行距和细分隔组织内容，辅助信息轻一档。
- 状态与动作　加载、空态和新数据占用同一列表区域。
- 中断与边界　刷新后以稳定键找回目标，不改变未更新行。

推荐先试 [基础呈现与组合](../src/component-examples/list-basic.tsx)。逐行查看标题与补充信息。

- `@ksf/sdk/list`。展示重复条目、辅助信息和条目操作。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 可变行高虚拟化、按key/group滚动控制器、拖动排序和无限请求由后续能力或应用承接。

- [`list.basic`](../src/component-examples/list-basic.tsx) 基础呈现与组合。逐行查看标题与补充信息。
- [`list.states`](../src/component-examples/list-states.tsx) 状态与变体。加载、空值、编辑或其他常见边界。
- [`list.virtual`](../src/component-examples/list-virtual.tsx) 固定高度虚拟列表。快速滚动长列表，检查可见行是否连续。
- [`list.grouped`](../src/component-examples/list-grouped.tsx) 分组列表。按分组标题定位条目。
- [`list.sticky`](../src/component-examples/list-sticky.tsx) 滚动区与粘性分组。滚过分界，查看固定标题更换。
- [`list.scroll`](../src/component-examples/list-scroll.tsx) 限定高度滚动。在限定区域内滚到最后一条。
- [`list.actions`](../src/component-examples/list-actions.tsx) 自定义条目与操作。在单行中执行附加操作。
- [`list.empty`](../src/component-examples/list-empty.tsx) 空列表与创建入口。从空列表进入创建流程。
- [`list.scrollto`](../src/component-examples/list-scrollto.tsx) 通过原生 ref 定位。使用列表引用定位到指定条目。
- [`list.pagination`](../src/component-examples/list-pagination.tsx) 分页与列表组合。切换页码，检查当前行范围。

### DSP-03 · 表格 / Table

展示行列数据与基本排序、选择等交互。

**设计与验收**

- 材质结构　薄纸表头与行线对齐，选中行有窄蓝边。
- 状态与动作　按列排序时行沿真实键重排，表夹轻抬，联动行同步变化。
- 中断与边界　中断排序保留选择，空数据与加载状态分别显示。

推荐先试 [排序与状态筛选](../src/component-examples/table-refraction.tsx)。点击日期排序，选择另一行，再点状态筛选。

- `@ksf/sdk/table`。展示行列数据与基本排序、选择等交互。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 多列优先级排序、多选筛选器、原生树表、分组表头、拖动排序手势与虚拟表格后续评估。

- [`table.basic`](../src/component-examples/table-basic.tsx) 排序与筛选。点击记录数排序，用状态筛选资料。可切换密度、选择方式、分页和加载状态。
- [`table.selection`](../src/component-examples/table-selection.tsx) 选择、分页与行详情。跨页选择、禁用行、展开及页大小。
- [`table.states`](../src/component-examples/table-states.tsx) 加载、空表和固定区域。内容保留、固定首列、固定表头和滚动。
- [`table.small`](../src/component-examples/table-small.tsx) 紧凑尺寸。比较紧凑行高下的文字和操作入口。
- [`table.bordered`](../src/component-examples/table-bordered.tsx) 边框表格。沿行列边界对应表头与数据。
- [`table.select`](../src/component-examples/table-select.tsx) 多行选择与禁用行。全选后核对停用行是否被跳过。
- [`table.radio`](../src/component-examples/table-radio.tsx) 单行选择。依次选择两行，只保留最后一项。
- [`table.pagination`](../src/component-examples/table-pagination.tsx) 分页、页容量与跳页。改变页容量，再跳到指定页。
- [`table.fixed-header`](../src/component-examples/table-fixed-header.tsx) 固定表头与纵向滚动。向下滚动，表头仍在上方。
- [`table.expand`](../src/component-examples/table-expand.tsx) 展开行详情。展开一行查看补充内容，再收起。
- [`table.footer`](../src/component-examples/table-footer.tsx) 标题、页脚与汇总。区分表头说明、行数据和统计合计。
- [`table.headerless`](../src/component-examples/table-headerless.tsx) 隐藏表头。查看没有列标题的行数据。
- [`table.default-sort`](../src/component-examples/table-default-sort.tsx) 默认排序与筛选。核对打开时已有的排序与筛选。
- [`table.empty`](../src/component-examples/table-empty.tsx) 空数据与自定义入口。查看无记录时的替代操作。
- [`table.striped`](../src/component-examples/table-striped.tsx) 行样式与状态。比较不同状态行的背景与文字。
- [`table.controlled`](../src/component-examples/table-controlled.tsx) 受控选择与跨页保留。勾选后翻页，返回查看保留的选择。
- [`table.sort-control`](../src/component-examples/table-sort-control.tsx) 外部控制排序与筛选。从外部改变条件，核对表头和结果行。
- [`table.custom-filter`](../src/component-examples/table-custom-filter.tsx) 应用搜索与自定义筛选。输入关键词，核对调用方筛出的记录。
- [`table.fixed-columns`](../src/component-examples/table-fixed-columns.tsx) 固定首尾列与横向滚动。左右滚动，中间列移动而首尾仍可见。
- [`table.ellipsis`](../src/component-examples/table-ellipsis.tsx) 长文本省略与完整标题。悬停省略文字查看完整内容。
- [`table.edit`](../src/component-examples/table-edit.tsx) 可编辑单元格。修改单元格，检查本页数据是否更新。
- [`table.delete`](../src/component-examples/table-delete.tsx) 行操作与删除。从行内移除一项，只影响演示数据。
- [`table.merge`](../src/component-examples/table-merge.tsx) 合并单元格。沿跨行或跨列的单元格读取对应关系。
- [`table.nested`](../src/component-examples/table-nested.tsx) 嵌套表格。展开查看内层表格，核对两级表头。
- [`table.columns`](../src/component-examples/table-columns.tsx) 动态显示列。切换列的可见性，检查其余列重排。
- [`table.reorder`](../src/component-examples/table-reorder.tsx) 应用控制列顺序。改变列序，核对标题与数据一起移动。
- [`table.resize`](../src/component-examples/table-resize.tsx) 应用控制列宽。调整列宽，检查长内容的呈现。
- [`table.loading`](../src/component-examples/table-loading.tsx) 异步加载与刷新。点击刷新，等待本地模拟数据恢复。
- [`table.manual`](../src/component-examples/table-manual.tsx) 应用接管服务端分页。切页时由示例提供当前数据，模拟服务端分页。
- [`table.refraction`](../src/component-examples/table-refraction.tsx) 排序与状态筛选。点击日期排序，选择另一行，再点状态筛选。

### DSP-04 · 树形视图 / TreeView

展示可展开的层级节点并支持选择与键盘定位。

**设计与验收**

- 材质结构　目录枝线与折角保持整齐缩进。
- 状态与动作　展开改变分支高度，所选叶与表格按同一 ID 联动。
- 中断与边界　收起只隐藏后代，焦点回可访问节点。

推荐先试 [展开与选择](../src/component-examples/tree-view-refraction.tsx)。选择子项，连续收放目录，观察层线与选中面。

- `@ksf/sdk/tree-view`。展示可展开的层级节点并支持选择与键盘定位。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 树拖放排序、远端懒加载和虚拟树后续评估。

- [`tree-view.basic`](../src/component-examples/tree-view-basic.tsx) 使用方向键展开分支。使用方向键展开分支，移动焦点并选择一项。
- [`tree-view.states`](../src/component-examples/tree-view-states.tsx) 分别勾选目录中的父项和子项。分别勾选目录中的父项和子项。
- [`tree-view.lines`](../src/component-examples/tree-view-lines.tsx) 连接线与节点图标。沿连接线辨认分支与叶节点。
- [`tree-view.strict`](../src/component-examples/tree-view-strict.tsx) 独立勾选。切换父节点，检查子节点是否保持原值。
- [`tree-view.cascade`](../src/component-examples/tree-view-cascade.tsx) 父子联动与半选。勾选部分子项，再从父节点全选。
- [`tree-view.search`](../src/component-examples/tree-view-search.tsx) 树搜索与匹配高亮。输入关键词，定位树中高亮的内容。
- [`tree-view.expand`](../src/component-examples/tree-view-expand.tsx) 展开控制与点击标题展开。分别从外部和标题展开分支。
- [`tree-view.label`](../src/component-examples/tree-view-label.tsx) 自定义节点内容。查看节点标题旁的自定义信息。
- [`tree-view.disabled`](../src/component-examples/tree-view-disabled.tsx) 禁用节点与独立禁用复选框。比较不可进入的节点和仅禁止勾选的节点。
- [`tree-view.refraction`](../src/component-examples/tree-view-refraction.tsx) 展开与选择。选择子项，连续收放目录，观察层线与选中面。

### DSP-05 · 详情属性列表 / DescriptionList

以名称和值配对展示对象属性。

**设计与验收**

- 材质结构　轻标签与正文字段逐行对齐。
- 状态与动作　按容器改变列数，长值换行且可复制。
- 中断与边界　内容更新后保持字段次序，空值有统一占位。

推荐先试 [基础呈现与组合](../src/component-examples/description-list-basic.tsx)。逐项对应名称与数值，缩窄后查看分列。

- `@ksf/sdk/description-list`。以名称和值配对展示对象属性。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。

- [`description-list.basic`](../src/component-examples/description-list-basic.tsx) 基础呈现与组合。逐项对应名称与数值，缩窄后查看分列。
- [`description-list.states`](../src/component-examples/description-list-states.tsx) 状态与变体。加载、空值、编辑或其他常见边界。
- [`description-list.bordered`](../src/component-examples/description-list-bordered.tsx) 带边框详情。沿边界查找每个字段的对应值。
- [`description-list.vertical`](../src/component-examples/description-list-vertical.tsx) 纵向标签。先读标签，再读下方的内容。
- [`description-list.vertical-border`](../src/component-examples/description-list-vertical-border.tsx) 纵向带边框。比较竖排字段的分隔边界。
- [`description-list.small`](../src/component-examples/description-list-small.tsx) 紧凑尺寸。查看紧凑行距下的对齐。
- [`description-list.columns`](../src/component-examples/description-list-columns.tsx) 单列与三列。比较不同列数下的信息密度。
- [`description-list.span`](../src/component-examples/description-list-span.tsx) 内容跨列。观察较长字段如何占用多列。
- [`description-list.complex`](../src/component-examples/description-list-complex.tsx) 富内容详情。在字段值中查看文字以外的控件。

### DSP-06 · 标签 / Tag

呈现分类、关键字或可移除的选中值。

**设计与验收**

- 材质结构　薄面和窄边表达分类，删除动作有独立位置。
- 状态与动作　可移除标签响应手势，静态标签保持安静。
- 中断与边界　取消删除保留原有顺序。

推荐先试 [基础呈现与组合](../src/component-examples/tag-basic.tsx)。比较不同语义标签的文字与颜色。

- `@ksf/sdk/tag`。呈现分类、关键字或可移除的选中值。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 Ant预设多色与拖动标签不纳入首版。

- [`tag.basic`](../src/component-examples/tag-basic.tsx) 基础呈现与组合。比较不同语义标签的文字与颜色。
- [`tag.states`](../src/component-examples/tag-states.tsx) 状态与变体。加载、空值、编辑或其他常见边界。
- [`tag.tones`](../src/component-examples/tag-tones.tsx) 语义颜色。filled与outlined两组语义色，22px基础。
- [`tag.icons`](../src/component-examples/tag-icons.tsx) 带图标标签。结合图标与文案识别标签。
- [`tag.remove`](../src/component-examples/tag-remove.tsx) 动态新增与删除。增加标签再移除，观察其余项补位。
- [`tag.checkable`](../src/component-examples/tag-checkable.tsx) 标签选中反馈。切换标签，检查当前选择。
- [`tag.disabled`](../src/component-examples/tag-disabled.tsx) 禁用与长文本。比较停用项和较长文案的显示。

### DSP-07 · 徽标 / Badge

在对象旁补充数量、标记或简短提示。

**设计与验收**

- 材质结构　小面积语义色，紧凑数位贴近所属对象。
- 状态与动作　数量改变只翻变化位，超过上限显示约定缩写。
- 中断与边界　清零按显示策略收束，不改变主体位置。

推荐先试 [基础呈现与组合](../src/component-examples/badge-basic.tsx)。识别未读计数在主体上的位置。

- `@ksf/sdk/badge`。在对象旁补充数量、标记或简短提示。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 缎带与自定义位置偏移后续评估。

- [`badge.basic`](../src/component-examples/badge-basic.tsx) 基础呈现与组合。识别未读计数在主体上的位置。
- [`badge.states`](../src/component-examples/badge-states.tsx) 状态与变体。五类状态点含processing脉冲，以及文本和零计数。
- [`badge.zero`](../src/component-examples/badge-zero.tsx) 零值与溢出上限。比较零值与超过上限后的读数。
- [`badge.dot`](../src/component-examples/badge-dot.tsx) 圆点与状态文案。结合圆点与文字辨认状态。
- [`badge.overlay`](../src/component-examples/badge-overlay.tsx) 包裹头像与按钮。检查角标相对头像和按钮的位置。
- [`badge.custom`](../src/component-examples/badge-custom.tsx) 自定义内容。查看数字以外的角标内容。
- [`badge.dynamic`](../src/component-examples/badge-dynamic.tsx) 动态计数。改变数值，查看角标宽度和读数。

### DSP-08 · 头像 / Avatar

展示人物或对象的图片、缩写和缺图回退。

**设计与验收**

- 材质结构　人物或首字母占稳圆形或方形轮廓。
- 状态与动作　图片加载成功替换占位，失败用备选名称。
- 中断与边界　更换来源后旧请求不覆盖新图。

推荐先试 [基础呈现与组合](../src/component-examples/avatar-basic.tsx)。比较头像内容与替代文字。

- `@ksf/sdk/avatar`。展示人物或对象的图片、缩写和缺图回退。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供全量头像素材或业务点击行为。

- [`avatar.basic`](../src/component-examples/avatar-basic.tsx) 基础呈现与组合。比较头像内容与替代文字。
- [`avatar.states`](../src/component-examples/avatar-states.tsx) 状态与变体。加载、空值、编辑或其他常见边界。
- [`avatar.sizes`](../src/component-examples/avatar-sizes.tsx) 多种尺寸。标准small/medium/large与64px自定义尺寸。
- [`avatar.shape`](../src/component-examples/avatar-shape.tsx) 圆形与方形。对比两种裁切轮廓。
- [`avatar.image`](../src/component-examples/avatar-image.tsx) 图片与文本回退。图片不可用时检查替代文字。
- [`avatar.icon`](../src/component-examples/avatar-icon.tsx) 自定义图标。查看没有照片时的图形占位。
- [`avatar.colors`](../src/component-examples/avatar-colors.tsx) 应用样式与背景。对照背景色与姓名的对比。

### DSP-10 · 统计数值 / Statistic

突出单项数值、单位及辅助说明。

**设计与验收**

- 材质结构　数字等宽，单位退后，前后缀独立。
- 状态与动作　真实数字改变时只更新读数，加载时预留宽度。
- 中断与边界　未知值和零区分，减少动态直接落数。

推荐先试 [基础呈现与组合](../src/component-examples/statistic-basic.tsx)。对照数值精度、单位与标题。

- `@ksf/sdk/statistic`。突出单项数值、单位及辅助说明。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 专用Countdown／Timer接口后续评估；示例由应用显式启动并清理本地倒计时。

- [`statistic.basic`](../src/component-examples/statistic-basic.tsx) 基础呈现与组合。对照数值精度、单位与标题。
- [`statistic.states`](../src/component-examples/statistic-states.tsx) 状态与变体。加载、空值、编辑或其他常见边界。
- [`statistic.precision`](../src/component-examples/statistic-precision.tsx) 精度与数字格式。核对小数位、分组和实际数值。
- [`statistic.prefix`](../src/component-examples/statistic-prefix.tsx) 前后缀与趋势。区分数值、单位与趋势。
- [`statistic.format`](../src/component-examples/statistic-format.tsx) 自定义显示。对比原始数据和展示文案。
- [`statistic.loading`](../src/component-examples/statistic-loading.tsx) 异步状态。查看等待结束后数值的落位。
- [`statistic.countdown`](../src/component-examples/statistic-countdown.tsx) 应用管理倒计时。观察调用方更新的剩余时间。

### DSP-11 · 折叠内容 / Accordion

按标题展开或收起一组内容，可讨论单项披露用法。

**设计与验收**

- 材质结构　标题行与正文平铺，箭头和细分隔线标示展开，计数靠右。
- 状态与动作　折角转动与高度变化同步，完成数随勾选翻动。
- 中断与边界　展开中再点即可收回，收起后焦点不留在内部。

推荐先试 [清单收放](../src/component-examples/accordion-refraction.tsx)。展开勾选事项，再连续折叠展开，观察完成线。

- `@ksf/sdk/accordion`。按标题展开或收起一组内容，可讨论单项披露用法。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 整套Ant语义样式槽不照搬，应用使用KSF原生属性与样式。

- [`accordion.basic`](../src/component-examples/accordion-basic.tsx) 基础呈现与组合。打开分区，再收起检查标题位置。
- [`accordion.states`](../src/component-examples/accordion-states.tsx) 状态与变体。加载、空值、编辑或其他常见边界。
- [`accordion.multiple`](../src/component-examples/accordion-multiple.tsx) 同时展开多项。打开第二项，检查第一项是否保留。
- [`accordion.plain`](../src/component-examples/accordion-plain.tsx) 无边框折叠。通过间距辨认分区边界。
- [`accordion.end-icon`](../src/component-examples/accordion-end-icon.tsx) 展开图标靠右。观察展开标记在标题右侧的方向。
- [`accordion.icon`](../src/component-examples/accordion-icon.tsx) 自定义展开图标。比较开合前后的图形。
- [`accordion.icon-only`](../src/component-examples/accordion-icon-only.tsx) 仅点击图标展开。分别点击标题和图标，核对触发范围。
- [`accordion.sizes`](../src/component-examples/accordion-sizes.tsx) 大尺寸折叠。观察较高标题行中的对齐。
- [`accordion.unmount`](../src/component-examples/accordion-unmount.tsx) 收起时卸载内容。收起再打开，核对内部状态是否重置。
- [`accordion.controlled`](../src/component-examples/accordion-controlled.tsx) 受控展开与外部操作。从外部打开或合拢指定面板。
- [`accordion.extra`](../src/component-examples/accordion-extra.tsx) 标题附加操作。操作标题旁的按钮，检查面板开合。
- [`accordion.refraction`](../src/component-examples/accordion-refraction.tsx) 清单收放。展开勾选事项，再连续折叠展开，观察完成线。

### DSP-12 · 代码展示 / CodeBlock

以语言、行号和复制入口呈现只读代码。

**预研设计，尚未实现**

- 材质结构　等宽代码、行号与复制区分层。
- 状态与动作　长行允许横滚，复制有明确结果。
- 中断与边界　取消选择不改源文，失败允许手动复制。

待实现。没有正式导出或可执行例子。

### DSP-13 · Markdown阅读 / Markdown

渲染允许的Markdown内容并处理链接与代码。

**预研设计，尚未实现**

- 材质结构　纸白背景配分级标题、引文与代码块。
- 状态与动作　按章节定位，图表和代码独立处理溢出。
- 中断与边界　加载失败保留可读原文与当前位置。

待实现。没有正式导出或可执行例子。

### DSP-14 · 时间线 / Timeline

按时间或事件顺序展示节点、说明与相关操作。

**设计与验收**

- 材质结构　时间刻度列与内容列分离，节点落在同一轴。
- 状态与动作　新增记录延续原次序，活动节点随进度移动。
- 中断与边界　暂停后保留最近节点和完整历史。

推荐先试 [基础呈现与组合](../src/component-examples/timeline-basic.tsx)。沿连接线核对事件顺序。

- `@ksf/sdk/timeline`。按时间或事件顺序展示节点、说明与相关操作。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 水平交替轴与任意内容自动测量布局后续评估。

- [`timeline.basic`](../src/component-examples/timeline-basic.tsx) 基础呈现与组合。沿连接线核对事件顺序。
- [`timeline.states`](../src/component-examples/timeline-states.tsx) 状态与变体。时间反转与filled/outlined可操作切换。
- [`timeline.alternate`](../src/component-examples/timeline-alternate.tsx) 交替时间轴。沿两侧交错的记录阅读时间顺序。
- [`timeline.end`](../src/component-examples/timeline-end.tsx) 内容靠右侧布局。比较节点与右侧文字的间隔。
- [`timeline.horizontal`](../src/component-examples/timeline-horizontal.tsx) 水平时间轴。从左到右阅读事件。
- [`timeline.pending`](../src/component-examples/timeline-pending.tsx) 待完成节点。查看末尾仍待处理的事项。
- [`timeline.reverse`](../src/component-examples/timeline-reverse.tsx) 倒序展示。从最近一条回看较早记录。
- [`timeline.icons`](../src/component-examples/timeline-icons.tsx) 自定义节点与颜色。通过节点形状与颜色区分事件。

### DSP-17 · 层叠卡片 / CardStack

层叠卡片，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　露出后页窄边，前页文字完整。
- 状态与动作　拖动使下一张从叠层接位，投影随距离变化。
- 中断与边界　未达阈值回原层，减少动态直接换序。

推荐先试 [抛掷牌堆与共享详情](../src/component-examples/kokonut-card-stack.tsx)。拖出栈顶卡片，再进入一张卡片的详情。

- `@ksf/sdk/card-stack`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 实际预订、付款、收藏持久化及外部服务由应用负责。

- [`kokonut.card-stack`](../src/component-examples/kokonut-card-stack.tsx) 抛掷牌堆与共享详情。拖出栈顶卡片，再进入一张卡片的详情。
- [`kokonut.card-stack-states`](../src/component-examples/kokonut-card-stack-states.tsx) 空内容与禁用。基础、特色交互与状态边界；数据和动作由当前示例持有。

### DSP-18 · 头像群与在线身份展示 / AvatarGroup

组合多个身份头像及在线提示。

**设计与验收**

- 材质结构　头像共享细纸边，状态贴近所属人物。
- 状态与动作　人数变化后重排，溢出人数可展开查看。
- 中断与边界　折叠回摘要，人物标识与在线状态不串位。

推荐先试 [基础呈现与组合](../src/component-examples/avatar-group-basic.tsx)。查看成员重叠方式与超量提示。

- `@ksf/sdk/avatar-group`。组合多个身份头像及在线提示。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供业务成员数据与权限判断。

- [`avatar-group.basic`](../src/component-examples/avatar-group-basic.tsx) 基础呈现与组合。查看成员重叠方式与超量提示。
- [`avatar-group.states`](../src/component-examples/avatar-group-states.tsx) 状态与变体。加载、空值、编辑或其他常见边界。
- [`avatar-group.overflow`](../src/component-examples/avatar-group-overflow.tsx) 超量成员摘要。核对可见人数与剩余人数之和。
- [`avatar-group.sizes`](../src/component-examples/avatar-group-sizes.tsx) 统一尺寸。比较相同尺寸下的重叠边缘。
- [`avatar-group.zero`](../src/component-examples/avatar-group-zero.tsx) 全部折叠。查看只保留人数时的入口。
- [`avatar-group.mixed`](../src/component-examples/avatar-group-mixed.tsx) 图片与文字成员。对照照片和文字头像的对齐。
- [`avatar-group.dynamic`](../src/component-examples/avatar-group-dynamic.tsx) 动态成员上限。调整显示人数，检查摘要变化。

### DSP-22 · 可展开卡片 / ExpandableCard

从卡片摘要展开补充内容。

**预研设计，尚未实现**

- 材质结构　摘要与详情共用同一纸页和标题。
- 状态与动作　展开从摘要延伸，详情按内容增长。
- 中断与边界　收起时回到原摘要和激活位置。

待实现。没有正式导出或可执行例子。

### DSP-24 · 二维码 / QRCode

将应用提供的文本编码为可扫描二维码。

**设计与验收**

- 材质结构　完整方形码面与足够净边，保持深浅对比。
- 状态与动作　准备、可扫描、失效和刷新各有说明。
- 中断与边界　刷新失败保留恢复入口，装饰不遮挡有效码点。

推荐先试 [基础与内容组合](../src/component-examples/qr-code-basic.tsx)。可用内容、真实交互与局部效果。

- `@ksf/sdk/qr-code`。将应用提供的文本编码为可扫描二维码。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 canvas输出与专门的文件下载API后续评估；图标二维码需应用验证扫码。

- [`qr-code.basic`](../src/component-examples/qr-code-basic.tsx) 基础与内容组合。可用内容、真实交互与局部效果。
- [`qr-code.states`](../src/component-examples/qr-code-states.tsx) 状态与效果设置。过期、关闭、悬停或自定义外观。
- [`qr-code.sizes`](../src/component-examples/qr-code-sizes.tsx) 多种尺寸。96/160/224及无边框，同一value本地绘制。
- [`qr-code.colors`](../src/component-examples/qr-code-colors.tsx) 自定义前景与背景。比较色块和底色之间的反差。
- [`qr-code.correction`](../src/component-examples/qr-code-correction.tsx) 高容错编码。查看提高容错等级后的编码密度。
- [`qr-code.icon`](../src/component-examples/qr-code-icon.tsx) 带自有图标。检查自有标志覆盖的中心区域。
- [`qr-code.quiet`](../src/component-examples/qr-code-quiet.tsx) 留白与边框。对照码面四周的空白。
- [`qr-code.statuses`](../src/component-examples/qr-code-statuses.tsx) 加载、过期、已扫描。观察不同阶段的遮罩和操作入口。
- [`qr-code.value`](../src/component-examples/qr-code-value.tsx) 动态内容与编码。改变内容后比较码面的变化。

### DSP-25 · 水印 / Watermark

在应用内容上展示重复文字水印。

**设计与验收**

- 材质结构　细淡印迹在独立覆盖层，正文优先。
- 状态与动作　随容器重排保持节距，无指针响应。
- 中断与边界　卸载清理图层，不打断选择和滚动。

推荐先试 [基础与内容组合](../src/component-examples/watermark-basic.tsx)。可用内容、真实交互与局部效果。

- `@ksf/sdk/watermark`。在应用内容上展示重复文字水印。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供防移除承诺、宿主水印注入或Ant观察器重建机制。

- [`watermark.basic`](../src/component-examples/watermark-basic.tsx) 基础与内容组合。可用内容、真实交互与局部效果。
- [`watermark.states`](../src/component-examples/watermark-states.tsx) 状态与效果设置。按测量后的gap设置密度，切换透明度。
- [`watermark.multiline`](../src/component-examples/watermark-multiline.tsx) 多行水印。查看多行文字在背景中的分布。
- [`watermark.image`](../src/component-examples/watermark-image.tsx) 图片水印。区分水印图案和前景内容。
- [`watermark.angle`](../src/component-examples/watermark-angle.tsx) 旋转角度与密度。旋转与gap组合，不使用旧固定周期裁切。
- [`watermark.font`](../src/component-examples/watermark-font.tsx) 字体大小与透明度。比较文字大小、颜色及倾斜角度。
- [`watermark.dynamic`](../src/component-examples/watermark-dynamic.tsx) 动态水印设置。改变参数，观察重复图案如何更新。

### DSP-26 · 边框光带 / BorderBeam

在内容边界提供可关闭的动态强调。

**设计与验收**

- 材质结构　反光严格限制在细边，内文保持静止。
- 状态与动作　沿边界走一圈或按活动状态提示。
- 中断与边界　关闭或减动保留边线，静态内容不持续闪烁。

推荐先试 [基础与内容组合](../src/component-examples/border-beam-basic.tsx)。可用内容、真实交互与局部效果。

- `@ksf/sdk/border-beam`。在内容边界提供可关闭的动态强调。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 逐束独立停点配置后续评估；当前可提供完整CSS渐变；不替代焦点和业务状态边界。

- [`border-beam.basic`](../src/component-examples/border-beam-basic.tsx) 基础与内容组合。可用内容、真实交互与局部效果。
- [`border-beam.states`](../src/component-examples/border-beam-states.tsx) 状态与效果设置。过期、关闭、悬停或自定义外观。
- [`border-beam.multiple`](../src/component-examples/border-beam-multiple.tsx) 多束光线。追踪多条亮线经过同一边缘的顺序。
- [`border-beam.width`](../src/component-examples/border-beam-width.tsx) 线宽与圆角。检查转角处的光线是否连续。
- [`border-beam.gradient`](../src/component-examples/border-beam-gradient.tsx) 渐变光线。观察不同颜色沿边界过渡。
- [`border-beam.hover`](../src/component-examples/border-beam-hover.tsx) 悬停或聚焦显示。移入或用 Tab 聚焦，离开后检查回落。
- [`border-beam.speed`](../src/component-examples/border-beam-speed.tsx) 动画周期。比较亮线走完一圈的用时。
- [`border-beam.disabled`](../src/component-examples/border-beam-disabled.tsx) 禁用动态效果。关闭动态后查看静止边界。

### DSP-27 · 翻转卡片 / FlipCard

翻转卡片，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　正反面各自保留清晰纸面和共同转轴。
- 状态与动作　绕固定边翻转，越过侧面再显另一面。
- 中断与边界　中途反选可返回，隐藏面不接受操作。

推荐先试 [厚度、扫光与惯性翻面](../src/component-examples/kokonut-card-flip.tsx)。翻至背面查看票据，再翻回正面。

- `@ksf/sdk/flip-card`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.card-flip`](../src/component-examples/kokonut-card-flip.tsx) 厚度、扫光与惯性翻面。翻至背面查看票据，再翻回正面。
- [`kokonut.card-flip-disabled`](../src/component-examples/kokonut-card-flip-disabled.tsx) 不可翻转。基础、特色交互与状态边界；数据和动作由当前示例持有。

### DSP-29 · 活动目标环 / ActivityRings

活动目标环，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　同心环有独立色与文本读数。
- 状态与动作　各环按目标比例增长，聚焦时指出对应值。
- 中断与边界　移开恢复整组，未知值不绘制虚假完成量。

推荐先试 [分圈绘制、目标溢出与图例联动](../src/component-examples/kokonut-apple-activity-card.tsx)。检查进度超过一圈时对应的图例。

- `@ksf/sdk/activity-rings`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.apple-activity-card`](../src/component-examples/kokonut-apple-activity-card.tsx) 分圈绘制、目标溢出与图例联动。检查进度超过一圈时对应的图例。
- [`kokonut.apple-activity-card-states`](../src/component-examples/kokonut-apple-activity-card-states.tsx) 零值与未知目标。基础、特色交互与状态边界；数据和动作由当前示例持有。

### DSP-30 · 活动地形 / ActivityTerrain

活动地形，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　以数据高低组织地形，保留坐标与说明。
- 状态与动作　指向某日强调相应峰与读数。
- 中断与边界　离开恢复全景，减少动态时可直接读数据。

推荐先试 [真实挤出地形、惯性旋转与平面切换](../src/component-examples/kokonut-activity-terrain.tsx)。拖动旋转地形，再切换平面核对同一组数据。

- `@ksf/sdk/activity-terrain`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.activity-terrain`](../src/component-examples/kokonut-activity-terrain.tsx) 真实挤出地形、惯性旋转与平面切换。拖动旋转地形，再切换平面核对同一组数据。
- [`kokonut.activity-terrain-empty`](../src/component-examples/kokonut-activity-terrain-empty.tsx) 没有活动。基础、特色交互与状态边界；数据和动作由当前示例持有。

### DSP-31 · 收据打印组合 / ReceiptPrinter

收据打印组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　纸口、齿边、账目与合计同轴。
- 状态与动作　小票沿出纸方向逐段显露，停止后可读全票。
- 中断与边界　重播先清理上一张，减动直接露出最终明细。

推荐先试 [逐行出纸、摆动与撕取](../src/component-examples/kokonut-receipt-printer.tsx)。逐行出纸、摆动与撕取。收据打印组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 示例不连接支付、邮件、日历、定位、订单、代码执行或人工客服；接入真实服务必须由应用实现。

- [`kokonut.receipt-printer`](../src/component-examples/kokonut-receipt-printer.tsx) 逐行出纸、摆动与撕取。逐行出纸、摆动与撕取。收据打印组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。
- [`kokonut.receipt-printer-states`](../src/component-examples/kokonut-receipt-printer-states.tsx) 手动开始与键盘撕取。不自动打印，使用可访问按钮启动纸张模拟。

### DSP-32 · 指标卡片组合 / MetricCard

指标卡片组合，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　等宽主数、趋势和时间范围分出层次。
- 状态与动作　切换区间联动曲线与读数，焦点定位相应数据点。
- 中断与边界　移出恢复汇总，过期响应不覆盖当前周期。

推荐先试 [指标查看、拖选范围与分类](../src/component-examples/kokonut-metric-card.tsx)。指标查看、拖选范围与分类。指标卡片组合，数据及业务动作通过KSF公共组件和应用状态组织。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.metric-card`](../src/component-examples/kokonut-metric-card.tsx) 指标查看、拖选范围与分类。指标查看、拖选范围与分类。指标卡片组合，数据及业务动作通过KSF公共组件和应用状态组织。
- [`kokonut.metric-card-states`](../src/component-examples/kokonut-metric-card-states.tsx) 空数据与短序列。空态及不足前一周期的短序列，不制造真实统计。

### DSP-33 · 可用性卡片组合 / UptimeCard

可用性卡片组合，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　短竖条共用基线，正常与异常另有文字。
- 状态与动作　逐段查看时间及可用状态。
- 中断与边界　取消查看恢复总览，无数据与不可用分开。

推荐先试 [90日状态、悬停放大与事件日志](../src/component-examples/kokonut-uptime-card.tsx)。90日状态、悬停放大与事件日志。可用性卡片组合，数据及业务动作通过KSF公共组件和应用状态组织。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.uptime-card`](../src/component-examples/kokonut-uptime-card.tsx) 90日状态、悬停放大与事件日志。90日状态、悬停放大与事件日志。可用性卡片组合，数据及业务动作通过KSF公共组件和应用状态组织。
- [`kokonut.uptime-card-states`](../src/component-examples/kokonut-uptime-card-states.tsx) 空服务与当前故障。空服务及当前故障只读数据；点击日条查看日志。

### DSP-34 · 预算环组合 / SpendingRing

预算环组合，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　环长表示比例，中心金额和分类说明对齐。
- 状态与动作　切换分类时金额、弧段与图例共同更新。
- 中断与边界　返回总额恢复完整环，超支有明确说明。

推荐先试 [旋转分类、轻甩吸附与键盘](../src/component-examples/kokonut-spending-ring.tsx)。保留上游特色操作，提供键盘替代；示例使用本地模拟数据。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.spending-ring`](../src/component-examples/kokonut-spending-ring.tsx) 旋转分类、轻甩吸附与键盘。保留上游特色操作，提供键盘替代；示例使用本地模拟数据。

### DSP-40 · 隐藏文字 / SpoilerText

隐藏文字，使用KSF主题、公共属性与独立窗口状态。

**设计与验收**

- 材质结构　遮蔽粒子依附文字真实轮廓。
- 状态与动作　明确操作后揭开文字，回收时恢复覆盖。
- 中断与边界　减少动态直接切换，遮挡层不承担权限保护。

推荐先试 [揭示遮罩下的文字](../src/component-examples/kokonut-spoiler-text.tsx)。揭示遮罩下的文字，核对未展开的部分。

- `@ksf/sdk/spoiler-text`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 Canvas2D / CSS / 按需Motion自主适配，不等同上游WebGL、着色器或逐像素物理仿真。

- [`kokonut.spoiler-text`](../src/component-examples/kokonut-spoiler-text.tsx) 揭示遮罩下的文字。揭示遮罩下的文字，核对未展开的部分。
- [`kokonut.spoiler-text-states`](../src/component-examples/kokonut-spoiler-text-states.tsx) 长文字遮罩。查看不同文字长度下的遮罩范围。

### DSP-41 · 翻页书册 / PageFlip

翻页书册，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　书脊、正反纸面和边缘阴影分层。
- 状态与动作　翻页绕装订侧进行，折角和投影随翻动变化。
- 中断与边界　快速翻回不跳过终点，收稳后仅当前页可操作。

推荐先试 [纸页折角、双页书脊与窄窗单页](../src/component-examples/kokonut-page-flip.tsx)。从书页边缘翻动，查看单页与双页的阅读位置。

- `@ksf/sdk/page-flip`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.page-flip`](../src/component-examples/kokonut-page-flip.tsx) 纸页折角、双页书脊与窄窗单页。从书页边缘翻动，查看单页与双页的阅读位置。
- [`kokonut.page-flip-empty`](../src/component-examples/kokonut-page-flip-empty.tsx) 空书册。基础、特色交互与状态边界；数据和动作由当前示例持有。

### DSP-46 · 登机牌组合 / BoardingPass

登机牌组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　主票与票根沿虚线相接，关键信息高对比。
- 状态与动作　展开票面或分开票根时仍保留航段信息。
- 中断与边界　取消恢复整票，条码区保持无遮挡。

推荐先试 [登机牌翻字与航班变更](../src/component-examples/kokonut-boarding-pass.tsx)。切换航班状态，检查变化的时间与登机口。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 组合只展示本地虚构数据；实际金融、预订、日历和航班服务由应用接入。

- [`kokonut.boarding-pass`](../src/component-examples/kokonut-boarding-pass.tsx) 登机牌翻字与航班变更。切换航班状态，检查变化的时间与登机口。
- [`kokonut.boarding-pass-states`](../src/component-examples/kokonut-boarding-pass-states.tsx) 延误状态。对比原计划和延误后的登机信息。

## 媒体浏览与预览

保留内容本身的颜色和比例。工具不得遮挡裁切焦点，支持按键与触摸。失败给出替代文字，预览关闭后返回原触发者，卸载时释放资源。

### DSP-09 · 图片 / Image

呈现图片、替代文本与失败回退。

**设计与验收**

- 材质结构　比例槽先占位，影像不叠加材质滤镜。
- 状态与动作　加载完成后显示原图，可预览时给出入口。
- 中断与边界　失败出现替代信息，切源不闪回旧图。

推荐先试 [基础浏览](../src/component-examples/image-basic.tsx)。图片、集合与当前窗口预览。

- `@ksf/sdk/image`。呈现图片、替代文本与失败回退。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不包含视频、裁剪、下载服务或跨窗口预览；图片资源由应用提供。 灯箱暂不支持滚轮缩放和双指手势。

- [`image.basic`](../src/component-examples/image-basic.tsx) 基础浏览。图片、集合与当前窗口预览。
- [`image.states`](../src/component-examples/image-states.tsx) 状态与受控交互。失败回退、选择或播放状态。
- [`image.preview`](../src/component-examples/image-preview.tsx) 点击预览。打开大图再退出，检查焦点位置。
- [`image.fallback`](../src/component-examples/image-fallback.tsx) 失败与替代图片。原图不可用时查看备用图。
- [`image.error`](../src/component-examples/image-error.tsx) 明确错误内容。识别图片加载失败后的文字说明。
- [`image.contain`](../src/component-examples/image-contain.tsx) 完整包含。比较原图比例与容器留白。
- [`image.placeholder`](../src/component-examples/image-placeholder.tsx) 加载占位。等待图片替换占位内容。
- [`image.preview-source`](../src/component-examples/image-preview-source.tsx) 缩略图与高清图。打开缩略图后对照大图细节。
- [`image.fits`](../src/component-examples/image-fits.tsx) 不同适应方式。比较完整显示与裁剪填充的差异。

### EXT-08 · 音视频播放 / MediaPlayer

提供播放、进度、音量与字幕等媒体控制。

**预研设计，尚未实现**

- 材质结构　播放面与控制条分离，进度槽和时间等宽。
- 状态与动作　播放、缓冲、暂停与定位有独立反馈。
- 中断与边界　取消拖动回到原播放点，退出时释放媒体。

待实现。没有正式导出或可执行例子。

### DSP-15 · 轮播 / Carousel

在一组内容中按项切换并提供键盘/翻页入口。

**设计与验收**

- 材质结构　图片共用稳定视口，指示条靠边。
- 状态与动作　上一张和下一张按方向移动，指示与页码同步。
- 中断与边界　用户操作接管自动轮播，暂停后不抢页。

推荐先试 [基础浏览](../src/component-examples/carousel-basic.tsx)。图片、集合与当前窗口预览。

- `@ksf/sdk/carousel`。在一组内容中按项切换并提供键盘/翻页入口。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不包含视频、裁剪、下载服务或跨窗口预览；图片资源由应用提供。 不覆盖多项同屏、复杂拖拽轨道和循环无缝转场。

- [`carousel.basic`](../src/component-examples/carousel-basic.tsx) 基础浏览。图片、集合与当前窗口预览。
- [`carousel.states`](../src/component-examples/carousel-states.tsx) 状态与受控交互。失败回退、选择或播放状态。
- [`carousel.fade`](../src/component-examples/carousel-fade.tsx) 渐隐切换。切换内容，查看前后两张如何交接。
- [`carousel.autoplay`](../src/component-examples/carousel-autoplay.tsx) 自动播放与暂停。观察自动切换，暂停后检查当前项。
- [`carousel.progress`](../src/component-examples/carousel-progress.tsx) 自动播放进度条。对照进度条与下一次切换时机。
- [`carousel.arrows`](../src/component-examples/carousel-arrows.tsx) 箭头与无圆点。使用前后按钮浏览，检查当前图片。
- [`carousel.nonloop`](../src/component-examples/carousel-nonloop.tsx) 首尾边界。在第一张和最后一张尝试继续翻动。
- [`carousel.positions`](../src/component-examples/carousel-positions.tsx) 指示器位置。比较页码标记相对画面的位置。
- [`carousel.controlled`](../src/component-examples/carousel-controlled.tsx) 外部控制当前页。从外部切换索引，核对实际画面。

### DSP-16 · 媒体画廊 / Gallery

以集合方式浏览、选择和预览媒体。

**设计与验收**

- 材质结构　缩略图按轨道排列，当前图有明确选框。
- 状态与动作　选择缩略图切换主图和说明。
- 中断与边界　返回列表保留原位置，失败项可跳过。

推荐先试 [基础浏览](../src/component-examples/gallery-basic.tsx)。图片、集合与当前窗口预览。

- `@ksf/sdk/gallery`。以集合方式浏览、选择和预览媒体。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不包含视频、裁剪、下载服务或跨窗口预览；图片资源由应用提供。 灯箱暂不支持滚轮缩放和双指手势。

- [`gallery.basic`](../src/component-examples/gallery-basic.tsx) 基础浏览。图片、集合与当前窗口预览。
- [`gallery.states`](../src/component-examples/gallery-states.tsx) 状态与受控交互。失败回退、选择或播放状态。
- [`gallery.spacing`](../src/component-examples/gallery-spacing.tsx) 间距与最小列宽。改变宽度，检查列数与图片间隙。
- [`gallery.no-preview`](../src/component-examples/gallery-no-preview.tsx) 纯展示图库。查看没有选择入口的图片排列。
- [`gallery.select`](../src/component-examples/gallery-select.tsx) 多选图片。选择多张后逐一取消。
- [`gallery.controlled`](../src/component-examples/gallery-controlled.tsx) 受控图片选择。对照外部记录与图片上的选中标记。
- [`gallery.dynamic`](../src/component-examples/gallery-dynamic.tsx) 动态图库与空状态。增删图片，检查最后一张移除后的状态。
- [`kokonut.lightbox-grid`](../src/component-examples/kokonut-lightbox-grid.tsx) 打开缩略图。固定源6图排布、精确缩略图往返、横滑切换、纵向拖动关闭、窗口内焦点。
- [`kokonut.lightbox-grid-states`](../src/component-examples/kokonut-lightbox-grid-states.tsx) 空集合与禁用浏览。本地空态、禁用、原生属性与ref；图片资产由应用提供。

### DSP-19 · 附件清单与预览 / AttachmentList

展示已接收附件、类型、移除和预览入口。

**设计与验收**

- 材质结构　文件缩影、名称与状态三列对齐。
- 状态与动作　选择后打开对应预览，上传进度贴近文件。
- 中断与边界　关闭返回原行，删除一项不影响其他预览。

推荐先试 [接收与基础交互](../src/component-examples/attachment-list-basic.tsx)。实际选择、条目或模拟传输。

- `@ksf/sdk/attachment-list`。展示已接收附件、类型、移除和预览入口。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供上传服务、认证或自动持久化；目录递归、分片续传、拖动排序和图片裁剪后续按需要接入。

- [`attachment-list.basic`](../src/component-examples/attachment-list-basic.tsx) 接收与基础交互。实际选择、条目或模拟传输。
- [`attachment-list.states`](../src/component-examples/attachment-list-states.tsx) 等待、上传、成功、失败与取消。按条目核对等待、传输和结束状态。
- [`attachment-list.picture`](../src/component-examples/attachment-list-picture.tsx) 缩略图列表。对照文件名称与缩略图。
- [`attachment-list.cards`](../src/component-examples/attachment-list-cards.tsx) 卡片与圆形缩略图。比较两种裁切下的附件信息。
- [`attachment-list.disabled`](../src/component-examples/attachment-list-disabled.tsx) 禁用列表操作。检查停用后哪些操作不可用。
- [`attachment-list.preview`](../src/component-examples/attachment-list-preview.tsx) 可操作图片预览。打开图片，再返回附件清单。
- [`attachment-list.empty`](../src/component-examples/attachment-list-empty.tsx) 空列表与自定义说明。没有附件时查看替代提示。

### DSP-21 · 图像对比 / ImageCompare

比较同位置的两张图像并调整分界。

**预研设计，尚未实现**

- 材质结构　两张图共用比例和取景框，分界柄独立。
- 状态与动作　拖动或键盘调整边界，左右标签始终可辨。
- 中断与边界　取消恢复上次边界，单图失败时说明缺失侧。

待实现。没有正式导出或可执行例子。

### OVR-05 · 媒体灯箱 / Lightbox

临时放大查看当前媒体并返回原集合。

**设计与验收**

- 材质结构　暗色观影面与单独的瓷面工具条。
- 状态与动作　打开定位当前媒体，缩放围绕观察点，切页同步说明。
- 中断与边界　Esc 关闭还焦，关闭时终止拖动和缩放。

推荐先试 [基础浏览](../src/component-examples/lightbox-basic.tsx)。图片、集合与当前窗口预览。

- `@ksf/sdk/lightbox`。临时放大查看当前媒体并返回原集合。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不包含视频、裁剪、下载服务或跨窗口预览；图片资源由应用提供。 灯箱暂不支持滚轮缩放和双指手势。

- [`lightbox.basic`](../src/component-examples/lightbox-basic.tsx) 基础浏览。图片、集合与当前窗口预览。
- [`lightbox.states`](../src/component-examples/lightbox-states.tsx) 状态与受控交互。失败回退、选择或播放状态。
- [`lightbox.tools`](../src/component-examples/lightbox-tools.tsx) 缩放、旋转、翻转与复位。调整图像方向和大小后恢复原图。
- [`lightbox.nonloop`](../src/component-examples/lightbox-nonloop.tsx) 到边界停止切换。到达末尾时检查下一张入口。
- [`lightbox.empty`](../src/component-examples/lightbox-empty.tsx) 空图库边界。没有图片时检查打开和切换入口。
- [`lightbox.start-index`](../src/component-examples/lightbox-start-index.tsx) 从指定图片打开。从选中的缩略图进入预览。
- [`lightbox.controlled`](../src/component-examples/lightbox-controlled.tsx) 受控图片序号。改变外部索引，对照当前图片。

### DSP-28 · 惯性卡片轨道 / MomentumCarousel

惯性卡片轨道，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　同一水平视线贯穿媒体卡，边缘保留下张线索。
- 状态与动作　拖动速度决定余程，接近目标时吸附。
- 中断与边界　再次按下接管惯性，轻点与滑动分开。

推荐先试 [惯性轨道、封面深度与视差](../src/component-examples/kokonut-carousel-cards.tsx)。快速滑动后松手，观察封面逐张停靠。

- `@ksf/sdk/momentum-carousel`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 实际预订、付款、收藏持久化及外部服务由应用负责。

- [`kokonut.carousel-cards`](../src/component-examples/kokonut-carousel-cards.tsx) 惯性轨道、封面深度与视差。快速滑动后松手，观察封面逐张停靠。
- [`kokonut.carousel-cards-states`](../src/component-examples/kokonut-carousel-cards-states.tsx) 空内容与禁用。基础、特色交互与状态边界；数据和动作由当前示例持有。

### DSP-35 · 图片焦点 / FocalPointPicker

图片焦点，使用KSF主题、公共属性与独立窗口状态。

**设计与验收**

- 材质结构　真实图片上只有焦点标和必要的裁切参考。
- 状态与动作　拖动焦点时同步多个比例预览。
- 中断与边界　边界内钳制坐标，取消保留已保存焦点。

推荐先试 [焦点拖动、裁切窗口与多比例预览](../src/component-examples/kokonut-focal-point-picker.tsx)。移动焦点，对照不同比例下的裁切结果。

- `@ksf/sdk/focal-point-picker`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 仅提供显示与交互；不包含真实语音识别、图片写入或视频转码。

- [`kokonut.focal-point-picker`](../src/component-examples/kokonut-focal-point-picker.tsx) 焦点拖动、裁切窗口与多比例预览。移动焦点，对照不同比例下的裁切结果。
- [`kokonut.focal-point-picker-states`](../src/component-examples/kokonut-focal-point-picker-states.tsx) 只读焦点与越界归一化。查看只读焦点和越界坐标最终落点。

### DSP-36 · 图片水平校正 / PhotoStraighten

图片水平校正，使用KSF主题、公共属性与独立窗口状态。

**设计与验收**

- 材质结构　图像平铺，校正尺置于浅槽，角度指针固定。
- 状态与动作　角度、画面和刻度一起转动，接近水平时方便微调。
- 中断与边界　复位回到零角，不改原文件。

推荐先试 [旋转校正、放大裁切与惯性尺标](../src/component-examples/kokonut-photo-straighten.tsx)。拖动刻度调整角度，检查裁切范围。

- `@ksf/sdk/photo-straighten`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 仅提供显示与交互；不包含真实语音识别、图片写入或视频转码。

- [`kokonut.photo-straighten`](../src/component-examples/kokonut-photo-straighten.tsx) 旋转校正、放大裁切与惯性尺标。拖动刻度调整角度，检查裁切范围。
- [`kokonut.photo-straighten-states`](../src/component-examples/kokonut-photo-straighten-states.tsx) 禁用校正。检查停用后图片和校正刻度能否保持原位。

### DSP-37 · 片段选择 / ClipTrimmer

片段选择，使用KSF主题、公共属性与独立窗口状态。

**设计与验收**

- 材质结构　帧带内凹，两端夹柄凸起，播放头只占一条细线。
- 状态与动作　拖两端裁切，拖中段整体平移，播放位置同步。
- 中断与边界　释放结束捕获，首尾不越界，播放头不撑大滚动区。

推荐先试 [磁吸手柄、范围拖动与循环预览](../src/component-examples/kokonut-clip-trimmer.tsx)。拖动起止把手，移动选区并循环预览。

- `@ksf/sdk/clip-trimmer`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 仅提供显示与交互；不包含真实语音识别、图片写入或视频转码。 当前KSF宿主策略未开放音视频播放；本机展示使用逐帧模拟，真实媒体播放单独接入和验收。

- [`kokonut.clip-trimmer`](../src/component-examples/kokonut-clip-trimmer.tsx) 磁吸手柄、范围拖动与循环预览。拖动起止把手，移动选区并循环预览。
- [`kokonut.clip-trimmer-states`](../src/component-examples/kokonut-clip-trimmer-states.tsx) 无媒体与空时长。拖动起止把手，移动选区并循环预览。

### DSP-38 · 字幕时间轴 / SyncedTranscript

字幕时间轴，使用KSF主题、公共属性与独立窗口状态。

**设计与验收**

- 材质结构　字幕正文平铺，当前词局部强调，进度槽上有凸起滑柄。
- 状态与动作　播放推进高亮，点词定位时间。
- 中断与边界　暂停停止追随，手动阅读不强夺滚动。

推荐先试 [逐词高亮、播放速率与跟随恢复](../src/component-examples/kokonut-synced-transcript.tsx)。播放时查看逐词定位，手动滚动后恢复跟随。

- `@ksf/sdk/synced-transcript`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 仅提供显示与交互；不包含真实语音识别、图片写入或视频转码。

- [`kokonut.synced-transcript`](../src/component-examples/kokonut-synced-transcript.tsx) 逐词高亮、播放速率与跟随恢复。播放时查看逐词定位，手动滚动后恢复跟随。
- [`kokonut.synced-transcript-states`](../src/component-examples/kokonut-synced-transcript-states.tsx) 空字幕与只读片段。没有字幕时查看空白提示，核对播放入口。

### DSP-39 · 播放卡片组合 / NowPlaying

播放卡片组合，使用KSF公共组件组织本地模拟，真实业务由应用接入。

**设计与验收**

- 材质结构　封面突出，控制与时间退到下缘。
- 状态与动作　播放状态、进度和图形反馈同步。
- 中断与边界　暂停或换曲终止旧动画，保留当前读数。

推荐先试 [唱片、拖动定位与模拟播放](../src/component-examples/kokonut-liquid-glass-card.tsx)。查看当前曲目、播放位置和控制区。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。
- 能力边界 示例不连接支付、邮件、日历、定位、订单、代码执行或人工客服；接入真实服务必须由应用实现。

- [`kokonut.liquid-glass-card`](../src/component-examples/kokonut-liquid-glass-card.tsx) 唱片、拖动定位与模拟播放。查看当前曲目、播放位置和控制区。
- [`kokonut.liquid-glass-card-states`](../src/component-examples/kokonut-liquid-glass-card-states.tsx) 没有可播放曲目。独立展示常见不可用、失败或边界状态；业务数据由应用持有。
- [`kokonut.liquid-glass-card-glass`](../src/component-examples/kokonut-liquid-glass-card-glass.tsx) 可选玻璃材质。查看当前曲目、播放位置和控制区。

### DSP-47 · 选片组合 / ContactSheet

选片组合，使用KSF主题、公共属性与独立窗口状态。

**设计与验收**

- 材质结构　接触印样边框与放大镜独立，选中只标当前张。
- 状态与动作　扫过预览，确认后保留选择和编号。
- 中断与边界　移开取消临时放大，不重置已经选定的底片。

推荐先试 [胶片排版、放大镜与标记选片](../src/component-examples/kokonut-contact-sheet.tsx)。移动放大镜查看细节，标记要保留的照片。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.contact-sheet`](../src/component-examples/kokonut-contact-sheet.tsx) 胶片排版、放大镜与标记选片。移动放大镜查看细节，标记要保留的照片。

## 反馈与数值

进度、错误和完成由真实状态驱动。读数同步，变化有明确终点。颜色以外提供文字或图形。减少动态时保留反馈，异步结束不能依赖动画事件。

### FDB-01 · 页内提示 / InlineAlert

在内容附近持续说明提示、风险或错误及处理入口。

**设计与验收**

- 材质结构　窄语义边和图形靠近说明文字。
- 状态与动作　出现时与所属区域一起排布，操作按钮独立。
- 中断与边界　关闭只收回该提示，重要错误应有其他可达入口。

推荐先试 [基础与常用状态](../src/component-examples/inline-alert-basic.tsx)。真实状态、主题和常见形态。

- `@ksf/sdk/inline-alert`。在内容附近持续说明提示、风险或错误及处理入口。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供Ant静态全局服务、Provider或业务请求；状态由应用持有。

- [`inline-alert.basic`](../src/component-examples/inline-alert-basic.tsx) 基础与常用状态。真实状态、主题和常见形态。
- [`inline-alert.states`](../src/component-examples/inline-alert-states.tsx) 操作、组合与边界。可操作的组合示例与业务职责。
- [`inline-alert.tones`](../src/component-examples/inline-alert-tones.tsx) 四种提示状态。四种语义色分别展示 outlined 与 filled；配色沿 KSF。
- [`inline-alert.description`](../src/component-examples/inline-alert-description.tsx) 标题与多行说明。对照标题和详细说明的阅读顺序。
- [`inline-alert.dismiss`](../src/component-examples/inline-alert-dismiss.tsx) 可关闭提示。关闭提示后检查周围内容补位。
- [`inline-alert.actions`](../src/component-examples/inline-alert-actions.tsx) 附加操作。通过提示中的按钮继续处理。
- [`inline-alert.banner`](../src/component-examples/inline-alert-banner.tsx) 横幅提示。检查横幅在整行中的显示范围。
- [`inline-alert.custom-icon`](../src/component-examples/inline-alert-custom-icon.tsx) 自定义图标与隐藏图标。比较有无图标时的文字起点。

### FDB-02 · 短暂通知 / Toast

在当前应用窗口内反馈简短操作结果。

**设计与验收**

- 材质结构　纸条与窄底沿，动作和关闭分开。
- 状态与动作　从入口方向弹出，计时随悬停与聚焦暂停，撤销指向原记录。
- 中断与边界　跨行撤销不改当前项目，退出回焦，超时清理计时器。

推荐先试 [归档与撤销](../src/component-examples/toast-refraction.tsx)。归档后悬停暂停计时，点撤销恢复。仅本地模拟。

- `@ksf/sdk/toast`。在当前应用窗口内反馈简短操作结果。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供Ant静态全局服务、Provider或业务请求；状态由应用持有。

- [`toast.basic`](../src/component-examples/toast-basic.tsx) 基础与常用状态。真实状态、主题和常见形态。
- [`toast.states`](../src/component-examples/toast-states.tsx) 操作、组合与边界。可操作的组合示例与业务职责。
- [`toast.tones`](../src/component-examples/toast-tones.tsx) 成功、信息、警告与错误。比较四种消息的状态标记和文字。
- [`toast.duration`](../src/component-examples/toast-duration.tsx) 持续显示与手动关闭。等待其他消息消失，再手动移除常驻消息。
- [`toast.update`](../src/component-examples/toast-update.tsx) 同一消息更新与异步结果。观察等待中的消息如何原位更新为最终结果。
- [`toast.actions`](../src/component-examples/toast-actions.tsx) 带操作的提示。在消息消失前执行附加操作。
- [`toast.limit`](../src/component-examples/toast-limit.tsx) 数量限制与多条消息。连续触发多条消息，查看最早一条何时退出。
- [`toast.positions`](../src/component-examples/toast-positions.tsx) 窗口内六个位置。比较不同位置的消息与窗口边缘的距离。
- [`toast.custom-icon`](../src/component-examples/toast-custom-icon.tsx) 自定义图标。查看自定义图形与消息正文的对齐。
- [`toast.refraction`](../src/component-examples/toast-refraction.tsx) 归档与撤销。归档后悬停暂停计时，点撤销恢复。仅本地模拟。

### FDB-03 · 进度指示 / Progress

呈现可量化的完成比例或阶段进展。

**设计与验收**

- 材质结构　分段凹轨、蓝色填充与独立读数。
- 状态与动作　进度与数位同步推进，错误和完成有独立标记。
- 中断与边界　中断停在实际比例，未知进度不虚构读数。

推荐先试 [进度启停](../src/component-examples/progress-refraction.tsx)。点击启停，看点阵图标、分段刻度和读数同步变化。

- `@ksf/sdk/progress`。呈现可量化的完成比例或阶段进展。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供Ant静态全局服务、Provider或业务请求；状态由应用持有。 进度渐变、圆形分步等复杂定制暂不覆盖。

- [`progress.basic`](../src/component-examples/progress-basic.tsx) 基础与常用状态。真实状态、主题和常见形态。
- [`progress.states`](../src/component-examples/progress-states.tsx) 操作、组合与边界。可操作的组合示例与业务职责。
- [`progress.circle`](../src/component-examples/progress-circle.tsx) 圆形进度。对照中心读数与环形轨迹。
- [`progress.dashboard`](../src/component-examples/progress-dashboard.tsx) 仪表盘进度。查看读数在开口圆弧中的落点。
- [`progress.steps`](../src/component-examples/progress-steps.tsx) 分段进度。核对点亮的段数。
- [`progress.success`](../src/component-examples/progress-success.tsx) 已成功部分。区分已经成功与正在处理的部分。
- [`progress.active`](../src/component-examples/progress-active.tsx) 活动状态。观察进行中的指示与实际完成比例。
- [`progress.small`](../src/component-examples/progress-small.tsx) 细线与小尺寸。对照不同厚度下的进度读数。
- [`progress.format`](../src/component-examples/progress-format.tsx) 自定义文案。查看进度数字以外的说明。
- [`progress.no-value`](../src/component-examples/progress-no-value.tsx) 隐藏数字。仅凭轨道判读当前进度。
- [`progress.color`](../src/component-examples/progress-color.tsx) 自定义进度色。比较不同填充颜色的可读性。
- [`progress.square`](../src/component-examples/progress-square.tsx) 直角进度条。观察直角端点与底槽对齐。
- [`progress.dynamic`](../src/component-examples/progress-dynamic.tsx) 动态进度与完成反馈。调整进度到完成，检查结束状态。
- [`progress.tones`](../src/component-examples/progress-tones.tsx) 成功、警告与错误。核对不同结果的符号和色彩。
- [`progress.refraction`](../src/component-examples/progress-refraction.tsx) 进度启停。点击启停，看点阵图标、分段刻度和读数同步变化。

### FDB-04 · 等待指示 / Spinner

说明正在处理但无法给出完成比例。

**设计与验收**

- 材质结构　小型点阵或转动刻线贴近等待对象。
- 状态与动作　仅在等待期间循环，延时结束后才显现。
- 中断与边界　完成、取消、离屏即停止，减动保留等待文本。

推荐先试 [基础与常用状态](../src/component-examples/spinner-basic.tsx)。真实状态、主题和常见形态。

- `@ksf/sdk/spinner`。说明正在处理但无法给出完成比例。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供Ant静态全局服务、Provider或业务请求；状态由应用持有。

- [`spinner.basic`](../src/component-examples/spinner-basic.tsx) 基础与常用状态。真实状态、主题和常见形态。
- [`spinner.states`](../src/component-examples/spinner-states.tsx) 操作、组合与边界。可操作的组合示例与业务职责。
- [`spinner.sizes`](../src/component-examples/spinner-sizes.tsx) 三种尺寸。比较不同大小与相邻文字的对齐。
- [`spinner.delay`](../src/component-examples/spinner-delay.tsx) 延迟显示避免闪烁。比较短暂等待与超过延迟后的显示。
- [`spinner.container`](../src/component-examples/spinner-container.tsx) 容器加载与阻止操作。等待期间尝试操作内容区。
- [`spinner.custom`](../src/component-examples/spinner-custom.tsx) 自定义加载图形。检查自定义图形在等待区中的位置。
- [`kokonut.loader`](../src/component-examples/kokonut-loader.tsx) 查看等待指示。查看等待指示，切换减少动态后核对静止标记。

### FDB-05 · 内容占位 / Skeleton

在内容加载期间保留预期结构与空间。

**设计与验收**

- 材质结构　浅灰行框预留实际尺寸，亮度变化低。
- 状态与动作　加载到达后原位换入内容，静态块不反复扫描。
- 中断与边界　失败转为错误说明，避免无限占位。

推荐先试 [基础与常用状态](../src/component-examples/skeleton-basic.tsx)。真实状态、主题和常见形态。

- `@ksf/sdk/skeleton`。在内容加载期间保留预期结构与空间。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不移植Ant语义样式槽与全局配置。

- [`skeleton.basic`](../src/component-examples/skeleton-basic.tsx) 基础与常用状态。真实状态、主题和常见形态。
- [`skeleton.states`](../src/component-examples/skeleton-states.tsx) 操作、组合与边界。可操作的组合示例与业务职责。
- [`skeleton.active`](../src/component-examples/skeleton-active.tsx) 活动动画。观察占位区域明暗变化。
- [`skeleton.avatar`](../src/component-examples/skeleton-avatar.tsx) 头像与段落。检查头像与相邻文本占位的比例。
- [`skeleton.rows`](../src/component-examples/skeleton-rows.tsx) 自定义段落行数。比较不同行数下的占用高度。
- [`skeleton.no-heading`](../src/component-examples/skeleton-no-heading.tsx) 只有正文。核对没有标题时的正文起点。
- [`skeleton.shapes`](../src/component-examples/skeleton-shapes.tsx) 按钮、输入框、头像与图片占位。比较不同内容对应的占位轮廓。
- [`skeleton.round`](../src/component-examples/skeleton-round.tsx) 圆角占位。观察占位块四角边缘。
- [`skeleton.loaded`](../src/component-examples/skeleton-loaded.tsx) 加载完成后替换内容。等待结束后检查真实内容是否对齐。

### FDB-06 · 空内容提示 / EmptyState

说明暂无内容的原因和可采取的下一步。

**设计与验收**

- 材质结构　轻图形与一条主说明，首个动作清晰。
- 状态与动作　按空数据或无结果提供相应入口。
- 中断与边界　数据到达撤去空态，避免抢焦。

推荐先试 [基础与常用状态](../src/component-examples/empty-state-basic.tsx)。真实状态、主题和常见形态。

- `@ksf/sdk/empty-state`。说明暂无内容的原因和可采取的下一步。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供Ant静态全局服务、Provider或业务请求；状态由应用持有。

- [`empty-state.basic`](../src/component-examples/empty-state-basic.tsx) 基础与常用状态。真实状态、主题和常见形态。
- [`empty-state.states`](../src/component-examples/empty-state-states.tsx) 操作、组合与边界。可操作的组合示例与业务职责。
- [`empty-state.compact`](../src/component-examples/empty-state-compact.tsx) 紧凑空状态。检查小区域内提示与操作的距离。
- [`empty-state.no-image`](../src/component-examples/empty-state-no-image.tsx) 隐藏插图。查看只保留文字时的层级。
- [`empty-state.custom-image`](../src/component-examples/empty-state-custom-image.tsx) 自定义插图。检查示意图和说明的对齐。
- [`empty-state.actions`](../src/component-examples/empty-state-actions.tsx) 空状态中的创建入口。从空白状态启动创建操作。
- [`empty-state.rich`](../src/component-examples/empty-state-rich.tsx) 富文本说明。在说明中辨认次级信息和入口。

### FDB-07 · 结果面板 / Result

在内容区域说明整体操作结果及后续操作。

**设计与验收**

- 材质结构　结果图形、说明和下一步分层。
- 状态与动作　完成后就位，成功与错误均有明确文字。
- 中断与边界　重试保留上下文，处理中防重复激活。

推荐先试 [基础与常用状态](../src/component-examples/result-basic.tsx)。真实状态、主题和常见形态。

- `@ksf/sdk/result`。在内容区域说明整体操作结果及后续操作。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供Ant静态全局服务、Provider或业务请求；状态由应用持有。

- [`result.basic`](../src/component-examples/result-basic.tsx) 基础与常用状态。真实状态、主题和常见形态。
- [`result.states`](../src/component-examples/result-states.tsx) 操作、组合与边界。可操作的组合示例与业务职责。
- [`result.status-success`](../src/component-examples/result-status-success.tsx) 成功结果。核对已完成提示和后续入口。
- [`result.status-info`](../src/component-examples/result-status-info.tsx) 信息结果。阅读中性提示与补充说明。
- [`result.status-warning`](../src/component-examples/result-status-warning.tsx) 警告结果。判断继续前需要留意的内容。
- [`result.status-error`](../src/component-examples/result-status-error.tsx) 失败结果。定位失败原因与后续动作。
- [`result.status-403`](../src/component-examples/result-status-403.tsx) 无权限结果。查看访问受限时的说明。
- [`result.status-404`](../src/component-examples/result-status-404.tsx) 未找到结果。查看目标不存在时的返回入口。
- [`result.status-500`](../src/component-examples/result-status-500.tsx) 服务错误结果。识别服务异常与可用的恢复路径。
- [`result.custom`](../src/component-examples/result-custom.tsx) 自定义图标与详细内容。从摘要继续阅读详细信息。

### FDB-08 · 用量仪表 / Meter

用量仪表，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　标尺与液面分层，读数置于稳定位置。
- 状态与动作　数值改变带动液位，阈值改变提示。
- 中断与边界　停止后保留准确比例，无数据时显示未知。

推荐先试 [可拖动液面、波纹与容量](../src/component-examples/kokonut-liquid-gauge.tsx)。拖动液面，核对容量和余量。

- `@ksf/sdk/meter`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.liquid-gauge`](../src/component-examples/kokonut-liquid-gauge.tsx) 可拖动液面、波纹与容量。拖动液面，核对容量和余量。
- [`kokonut.liquid-gauge-states`](../src/component-examples/kokonut-liquid-gauge-states.tsx) 只读、禁用与空容量。对比只读、停用和容量为零时的读数。

### FDB-09 · 通知提示 / Notification

在应用窗口内展示可关闭的详细通知。

**设计与验收**

- 材质结构　悬浮纸页按时间叠放，标题和动作分栏。
- 状态与动作　进出方向一致，关闭后其他通知补位。
- 中断与边界　操作中暂停消失计时，长正文允许继续阅读。

推荐先试 [基础与常用状态](../src/component-examples/notification-basic.tsx)。真实状态、主题和常见形态。

- `@ksf/sdk/notification`。在应用窗口内展示可关闭的详细通知。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供Ant静态全局服务、Provider或业务请求；状态由应用持有。

- [`notification.basic`](../src/component-examples/notification-basic.tsx) 基础与常用状态。真实状态、主题和常见形态。
- [`notification.states`](../src/component-examples/notification-states.tsx) 操作、组合与边界。加载更新、持续通知、添加五条后的默认层叠、悬停/聚焦展开和清空。
- [`notification.tones`](../src/component-examples/notification-tones.tsx) 成功、信息、警告与错误。比较四种消息的状态标记和文字。
- [`notification.duration`](../src/component-examples/notification-duration.tsx) 持续显示与手动关闭。等待其他消息消失，再手动移除常驻消息。
- [`notification.update`](../src/component-examples/notification-update.tsx) 同一消息更新与异步结果。观察等待中的消息如何原位更新为最终结果。
- [`notification.actions`](../src/component-examples/notification-actions.tsx) 带操作的提示。在消息消失前执行附加操作。
- [`notification.limit`](../src/component-examples/notification-limit.tsx) 数量限制与多条消息。连续触发多条消息，查看最早一条何时退出。
- [`notification.positions`](../src/component-examples/notification-positions.tsx) 窗口内六个位置。比较不同位置的消息与窗口边缘的距离。
- [`notification.custom-icon`](../src/component-examples/notification-custom-icon.tsx) 自定义图标。查看自定义图形与消息正文的对齐。
- [`kokonut.notification-stack`](../src/component-examples/kokonut-notification-stack.tsx) 通知窥视、展开与惯性滑动。通知窥视、展开与惯性滑动。在应用窗口内展示可关闭的详细通知。

### FDB-12 · 任务状态胶囊 / StatusIsland

任务状态胶囊，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　窄胶囊中只放关键阶段和主读数。
- 状态与动作　运行中更新标志，完成后缩回短状态。
- 中断与边界　失败展开原因，取消停止进度。

推荐先试 [任务胶囊、进度与重试取消](../src/component-examples/kokonut-status-island.tsx)。展开任务查看进度，尝试取消或重试。

- `@ksf/sdk/status-island`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.status-island`](../src/component-examples/kokonut-status-island.tsx) 任务胶囊、进度与重试取消。展开任务查看进度，尝试取消或重试。
- [`kokonut.status-island-states`](../src/component-examples/kokonut-status-island-states.tsx) 空闲与全部结束。受控拒绝、完成隐藏意图、进度与空任务；应用负责实际移除和业务动作。

### FDB-13 · 保存状态 / SaveStatus

保存状态，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　与编辑器同一基线，短状态文字配细标记。
- 状态与动作　修改、保存中、已保存依次反映真实回执。
- 中断与边界　迟到回执不覆盖新草稿，异常允许重试。

推荐先试 [KSF通用能力](../src/component-examples/save-status-basic.tsx)。由应用持有状态；按需接入通用KSF能力。

- `@ksf/sdk/save-status`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`save-status.basic`](../src/component-examples/save-status-basic.tsx) KSF通用能力。由应用持有状态；按需接入通用KSF能力。

### FDB-14 · 表情评价组合 / FeedbackRating

五档表情形变、原因标签与备注反馈。

**设计与验收**

- 材质结构　表情共用视觉重心，选中轮廓明确。
- 状态与动作　悬停预示选择，确认后只让所选表情回应。
- 中断与边界　取消预览恢复原选择，重复确认不重复送出。

推荐先试 [五档表情与原因反馈](../src/component-examples/kokonut-helpful-rating.tsx)。选择一档评价，继续选择原因。

- 按示例组合。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.helpful-rating`](../src/component-examples/kokonut-helpful-rating.tsx) 五档表情与原因反馈。选择一档评价，继续选择原因。

### FDB-15 · 项目空态组合 / ProjectEmpty

项目空态组合；沿固定免费原版保留布局、层次和主要交互，业务执行由应用接入。

**设计与验收**

- 材质结构　页面留白和主创建入口构成起点。
- 状态与动作　创建后由空态过渡到第一项。
- 中断与边界　取消创建保留当前页与输入线索。

推荐先试 [空态卡片、创建、重命名与模拟导入](../src/component-examples/kokonut-empty-state.tsx)。在本地示例中新建、重命名或模拟导入项目。

- 按示例组合。固定来源布局、动画及所属窗口内交互。
- 应用负责业务数据、请求、权限和实际执行；示例仅使用模拟状态。
- 接入前核对 通过View继承KSF主题；仅按需导入。 示例内操作使用本地模拟，真实服务由应用接入。
- 能力边界 不执行真实业务服务或持久化。

- [`kokonut.empty-state`](../src/component-examples/kokonut-empty-state.tsx) 空态卡片、创建、重命名与模拟导入。在本地示例中新建、重命名或模拟导入项目。

### FDB-16 · 部署检查组合 / DeploymentChecks

部署检查组合；沿固定免费原版保留布局、层次和主要交互，业务执行由应用接入。

**设计与验收**

- 材质结构　检查项与当前阶段按行对齐，失败文字高对比。
- 状态与动作　并行检查分别更新，全部通过才显示完成。
- 中断与边界　失败能定位具体项，重试不清除无关结果。

推荐先试 [失败检查、逐项重试与部署演示](../src/component-examples/kokonut-inline-alert.tsx)。逐项重试未通过的检查，不会部署真实应用。 仅使用本地数据，不发送请求。

- 按示例组合。固定来源布局、动画及所属窗口内交互。
- 应用负责业务数据、请求、权限和实际执行；示例仅使用模拟状态。
- 接入前核对 通过View继承KSF主题；仅按需导入。 示例内操作使用本地模拟，真实服务由应用接入。
- 能力边界 不执行真实业务服务或持久化。

- [`kokonut.inline-alert`](../src/component-examples/kokonut-inline-alert.tsx) 失败检查、逐项重试与部署演示。逐项重试未通过的检查，不会部署真实应用。 仅使用本地数据，不发送请求。

### FDB-17 · 自动保存编辑器组合 / AutosaveEditor

自动保存编辑器组合；沿固定免费原版保留布局、层次和主要交互，业务执行由应用接入。

**设计与验收**

- 材质结构　编辑面安静，保存状态固定在邻近位置。
- 状态与动作　输入暂停后提交，反馈与对应版本同步。
- 中断与边界　新输入中断旧等待，失败不丢本地正文。

推荐先试 [自动保存、离线累计与恢复同步](../src/component-examples/kokonut-save-status.tsx)。断开模拟连接后继续编辑，恢复后检查同步。

- 按示例组合。固定来源布局、动画及所属窗口内交互。
- 应用负责业务数据、请求、权限和实际执行；示例仅使用模拟状态。
- 接入前核对 通过View继承KSF主题；仅按需导入。 示例内操作使用本地模拟，真实服务由应用接入。
- 能力边界 不执行真实业务服务或持久化。

- [`kokonut.save-status`](../src/component-examples/kokonut-save-status.tsx) 自动保存、离线累计与恢复同步。断开模拟连接后继续编辑，恢复后检查同步。

### FDB-18 · 异步任务通知组合 / PromiseTasks

异步任务通知组合；沿固定免费原版保留布局、层次和主要交互，业务执行由应用接入。

**设计与验收**

- 材质结构　同一张通知卡容纳等待、完成与错误。
- 状态与动作　状态在原位替换，减少独立弹层。
- 中断与边界　失效任务不覆盖新结果，可取消时给出明确入口。

推荐先试 [进度边缘、堆叠、重试与撤销](../src/component-examples/kokonut-promise-toast.tsx)。连续创建模拟任务，查看进度、失败重试与撤销。

- 按示例组合。固定来源布局、动画及所属窗口内交互。
- 应用负责业务数据、请求、权限和实际执行；示例仅使用模拟状态。
- 接入前核对 通过View继承KSF主题；仅按需导入。 示例内操作使用本地模拟，真实服务由应用接入。
- 能力边界 不执行真实业务服务或持久化。

- [`kokonut.promise-toast`](../src/component-examples/kokonut-promise-toast.tsx) 进度边缘、堆叠、重试与撤销。连续创建模拟任务，查看进度、失败重试与撤销。
- [`kokonut.promise-toast-waiting`](../src/component-examples/kokonut-promise-toast-waiting.tsx) 持续任务、手动完成与通知状态。启动本地长任务后手动完成，查看等待、成功及通知关闭。

## 弹层与辅助说明

浮层只属于当前窗口。顶部和底部固定操作不遮住最后一行，内容滚动。弹层所在祖先保持可交互，只暂停路径外的兄弟节点。Esc 按层退出并还焦。

### OVR-01 · 对话框 / Dialog

承载需集中处理的模态内容并恢复触发点焦点。

**设计与验收**

- 材质结构　白纸正文、轻页眉与瓷面操作区，下层适度压暗。
- 状态与动作　从触发处展开，首焦点到目标字段，Tab 保持在层内。
- 中断与边界　组合输入先处理按键，取消或提交完成后归还焦点。

推荐先试 [项目重命名](../src/component-examples/dialog-refraction.tsx)。打开后清空名称再提交，看校验和回焦。仅本地模拟。

- `@ksf/sdk/dialog`。承载需集中处理的模态内容并恢复触发点焦点。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供全局静态确认方法或Ant上下文；默认相对所属窗口居中，关闭卸载内容。

- [`dialog.basic`](../src/component-examples/dialog-basic.tsx) 基础使用与归属。显隐、内容和所属窗口行为。
- [`dialog.states`](../src/component-examples/dialog-states.tsx) 异步、嵌套或边界。失败、层级、焦点和应用职责。
- [`dialog.form`](../src/component-examples/dialog-form.tsx) 重命名项目。编辑项目名称，试试空值校验、模拟保存失败和重试。Esc 放弃修改，仅在本页保存。
- [`dialog.custom-footer`](../src/component-examples/dialog-custom-footer.tsx) 自定义页脚。在底部操作区使用调用方提供的命令。
- [`dialog.no-footer`](../src/component-examples/dialog-no-footer.tsx) 无页脚。在没有底栏的情况下找到关闭入口。
- [`dialog.scroll`](../src/component-examples/dialog-scroll.tsx) 长内容与滚动。滚到最后一段，检查标题和操作区是否仍可到达。
- [`dialog.persistent`](../src/component-examples/dialog-persistent.tsx) 关闭时保留内容。修改内容后关闭再打开，检查原值。
- [`dialog.guard`](../src/component-examples/dialog-guard.tsx) 关闭条件与焦点返回。尝试关闭被拦截的面板，允许后检查焦点返回。
- [`dialog.width`](../src/component-examples/dialog-width.tsx) 自定义宽度。比较不同宽度下标题与操作区的对齐。
- [`dialog.top`](../src/component-examples/dialog-top.tsx) 非居中弹窗。查看靠近窗口顶部的定位方式。
- [`dialog.danger`](../src/component-examples/dialog-danger.tsx) 危险操作。辨认不可逆操作的确认与取消入口。
- [`dialog.async`](../src/component-examples/dialog-async.tsx) 异步提交与失败重试。首次模拟提交失败后再确认一次，核对关闭时机。
- [`dialog.nested`](../src/component-examples/dialog-nested.tsx) 嵌套窗口内弹层。在子窗口打开面板，检查遮罩和焦点范围。
- [`dialog.refraction`](../src/component-examples/dialog-refraction.tsx) 项目重命名。打开后清空名称再提交，看校验和回焦。仅本地模拟。

### OVR-02 · 抽屉面板 / Drawer

从应用内容一侧展开补充信息或编辑面板。

**设计与验收**

- 材质结构　靠边纸面与独立拖柄，边影靠近接缝。
- 状态与动作　沿指定侧边打开，拖动时位移与遮罩联动。
- 中断与边界　未达关闭阈值或被拒绝时回弹，关闭回到入口。

推荐先试 [详情与拖回](../src/component-examples/drawer-refraction.tsx)。向右拖动左侧把手，中途松开回弹或继续关闭。

- `@ksf/sdk/drawer`。从应用内容一侧展开补充信息或编辑面板。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 无全局drawer容器或宿主窗口控制；复杂推移内容动画后续评估。

- [`drawer.basic`](../src/component-examples/drawer-basic.tsx) 基础使用与归属。显隐、内容和所属窗口行为。
- [`drawer.states`](../src/component-examples/drawer-states.tsx) 异步、嵌套或边界。失败、层级、焦点和应用职责。
- [`drawer.form`](../src/component-examples/drawer-form.tsx) 弹层内表单。打开面板后依次填写字段，用 Tab 检查焦点顺序。
- [`drawer.custom-footer`](../src/component-examples/drawer-custom-footer.tsx) 自定义页脚。在底部操作区使用调用方提供的命令。
- [`drawer.no-footer`](../src/component-examples/drawer-no-footer.tsx) 无页脚。在没有底栏的情况下找到关闭入口。
- [`drawer.scroll`](../src/component-examples/drawer-scroll.tsx) 长内容与滚动。滚到最后一段，检查标题和操作区是否仍可到达。
- [`drawer.persistent`](../src/component-examples/drawer-persistent.tsx) 关闭时保留内容。修改内容后关闭再打开，检查原值。
- [`drawer.guard`](../src/component-examples/drawer-guard.tsx) 保留编辑草稿。尝试关闭有草稿的抽屉，再允许放弃。可额外开启向外拖动关闭。
- [`drawer.sides`](../src/component-examples/drawer-sides.tsx) 四个展开方向。分别从四边打开，核对面板和内容的方向。
- [`drawer.large`](../src/component-examples/drawer-large.tsx) 自定义面板尺寸。查看指定宽度或高度下的可用空间。
- [`drawer.resize`](../src/component-examples/drawer-resize.tsx) 拖动或键盘调整尺寸。拖动边缘，再聚焦分隔线用方向键微调。
- [`drawer.async`](../src/component-examples/drawer-async.tsx) 异步提交与失败重试。首次模拟提交失败后再确认一次，核对关闭时机。
- [`drawer.nested`](../src/component-examples/drawer-nested.tsx) 嵌套窗口内弹层。在子窗口打开面板，检查遮罩和焦点范围。
- [`drawer.refraction`](../src/component-examples/drawer-refraction.tsx) 详情与拖回。向右拖动左侧把手，中途松开回弹或继续关闭。

### OVR-03 · 锚定浮层 / Popover

相对触发器展示可交互的轻量补充内容。

**设计与验收**

- 材质结构　纸片边界与触发点有方向关系。
- 状态与动作　沿可用空间展开，空间改变后翻转或避让。
- 中断与边界　Esc 或外点关闭，滚动时保持归属。

推荐先试 [选择共享范围](../src/component-examples/popover-refraction.tsx)。沿菜单切换预选，用方向键和回车确认。仅本地模拟。

- `@ksf/sdk/popover`。相对触发器展示可交互的轻量补充内容。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 弹层点击不冒泡到触发器或底层业务行；不创建全局容器。

- [`popover.basic`](../src/component-examples/popover-basic.tsx) 基础交互与内容。真实触发、内容与业务回调。
- [`popover.states`](../src/component-examples/popover-states.tsx) 方向、键盘或异步状态。翻转、失败重试、禁用及焦点行为。
- [`popover.placements`](../src/component-examples/popover-placements.tsx) 十二个方向。依次打开不同方向，检查窗口边缘的避让。
- [`popover.triggers`](../src/component-examples/popover-triggers.tsx) 点击、悬停与聚焦。比较三种打开方式和离开后的状态。
- [`popover.controlled`](../src/component-examples/popover-controlled.tsx) 受控开关与内部关闭。从弹层内关闭，核对外部开关。
- [`popover.form`](../src/component-examples/popover-form.tsx) 浮层内输入与操作。聚焦弹层内字段并执行操作。
- [`popover.arrow`](../src/component-examples/popover-arrow.tsx) 隐藏箭头。检查去掉箭头后面板与触发点的距离。
- [`popover.refraction`](../src/component-examples/popover-refraction.tsx) 选择共享范围。沿菜单切换预选，用方向键和回车确认。仅本地模拟。

### OVR-04 · 文字提示 / Tooltip

在悬停或键盘焦点时补充简短、非交互说明。

**设计与验收**

- 材质结构　短说明配清晰反色底，避开目标与光标。
- 状态与动作　延时显示，键盘聚焦也可读。
- 中断与边界　快速移开不闪现，Esc 即收回。

推荐先试 [基础交互与内容](../src/component-examples/tooltip-basic.tsx)。真实触发、内容与业务回调。

- `@ksf/sdk/tooltip`。在悬停或键盘焦点时补充简短、非交互说明。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 交互内容使用Popover；关闭和所属窗口停用时清理定时器与弹层。

- [`tooltip.basic`](../src/component-examples/tooltip-basic.tsx) 基础交互与内容。真实触发、内容与业务回调。
- [`tooltip.states`](../src/component-examples/tooltip-states.tsx) 方向、键盘或异步状态。翻转、失败重试、禁用及焦点行为。
- [`tooltip.placements`](../src/component-examples/tooltip-placements.tsx) 十二个方向。检查提示相对触发点的方向与边界。
- [`tooltip.arrow`](../src/component-examples/tooltip-arrow.tsx) 箭头显示与隐藏。比较提示框与触发点的连接方式。
- [`tooltip.controlled`](../src/component-examples/tooltip-controlled.tsx) 受控显示与禁用。比较外部控制与停用时的内容可见性。
- [`tooltip.delay`](../src/component-examples/tooltip-delay.tsx) 延迟与键盘焦点。短暂悬停，再用 Tab 聚焦查看出现时机。
- [`tooltip.rich`](../src/component-examples/tooltip-rich.tsx) 多行与富文本内容。检查长文字换行和内容层级。
- [`tooltip.native`](../src/component-examples/tooltip-native.tsx) 原生元素与禁用按钮。分别聚焦可用控件与停用按钮外层。

### OVR-06 · 非模态侧边面板 / SidePanel

在当前内容一侧展示补充信息或编辑。

**设计与验收**

- 材质结构　检查器与主面平行，分界线窄而明确。
- 状态与动作　选择变化更新详情，主面继续可操作。
- 中断与边界　关闭仅收回检查器，主面保留选择。

推荐先试 [基础使用与归属](../src/component-examples/side-panel-basic.tsx)。显隐、内容和所属窗口行为。

- `@ksf/sdk/side-panel`。在当前内容一侧展示补充信息或编辑。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供遮罩或全局静态入口；固定占位布局使用AppLayout或SplitView。

- [`side-panel.basic`](../src/component-examples/side-panel-basic.tsx) 基础使用与归属。显隐、内容和所属窗口行为。
- [`side-panel.states`](../src/component-examples/side-panel-states.tsx) 异步、嵌套或边界。失败、层级、焦点和应用职责。
- [`side-panel.form`](../src/component-examples/side-panel-form.tsx) 弹层内表单。打开面板后依次填写字段，用 Tab 检查焦点顺序。
- [`side-panel.custom-footer`](../src/component-examples/side-panel-custom-footer.tsx) 自定义页脚。在底部操作区使用调用方提供的命令。
- [`side-panel.no-footer`](../src/component-examples/side-panel-no-footer.tsx) 无页脚。在没有底栏的情况下找到关闭入口。
- [`side-panel.scroll`](../src/component-examples/side-panel-scroll.tsx) 长内容与滚动。滚到最后一段，检查标题和操作区是否仍可到达。
- [`side-panel.persistent`](../src/component-examples/side-panel-persistent.tsx) 关闭时保留内容。修改内容后关闭再打开，检查原值。
- [`side-panel.guard`](../src/component-examples/side-panel-guard.tsx) 关闭条件与焦点返回。尝试关闭被拦截的面板，允许后检查焦点返回。
- [`side-panel.sides`](../src/component-examples/side-panel-sides.tsx) 四个展开方向。分别从四边打开，核对面板和内容的方向。
- [`side-panel.large`](../src/component-examples/side-panel-large.tsx) 自定义面板尺寸。查看指定宽度或高度下的可用空间。
- [`side-panel.resize`](../src/component-examples/side-panel-resize.tsx) 拖动或键盘调整尺寸。拖动边缘，再聚焦分隔线用方向键微调。
- [`side-panel.async`](../src/component-examples/side-panel-async.tsx) 异步提交与失败重试。首次模拟提交失败后再确认一次，核对关闭时机。
- [`side-panel.nested`](../src/component-examples/side-panel-nested.tsx) 嵌套窗口内弹层。在子窗口打开面板，检查遮罩和焦点范围。

### OVR-07 · 链接预览 / LinkPreview

查看链接的标题、摘要或预览图，并保留打开原文入口。

**预研设计，尚未实现**

- 材质结构　预览纸片保留站点名与目标地址。
- 状态与动作　等待后展示摘要，明确操作才跳转。
- 中断与边界　离开或取消终止过期加载，失败保留原链接。

待实现。没有正式导出或可执行例子。

### OVR-08 · 气泡确认 / Popconfirm

在触发操作附近确认或取消动作。

**设计与验收**

- 材质结构　动作旁的小纸层，危险键和取消键分开。
- 状态与动作　打开后先读后果，再执行已明确的确认。
- 中断与边界　外点与 Esc 只关闭，提交中避免重复。

推荐先试 [基础交互与内容](../src/component-examples/popconfirm-basic.tsx)。真实触发、内容与业务回调。

- `@ksf/sdk/popconfirm`。在触发操作附近确认或取消动作。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供静态全局确认；模态确认使用Dialog。

- [`popconfirm.basic`](../src/component-examples/popconfirm-basic.tsx) 基础交互与内容。真实触发、内容与业务回调。
- [`popconfirm.states`](../src/component-examples/popconfirm-states.tsx) 方向、键盘或异步状态。翻转、失败重试、禁用及焦点行为。
- [`popconfirm.danger`](../src/component-examples/popconfirm-danger.tsx) 危险操作确认。试着取消后再确认，观察两条操作路径。
- [`popconfirm.labels`](../src/component-examples/popconfirm-labels.tsx) 自定义按钮文字。辨认不同业务文案对应的结果。
- [`popconfirm.description`](../src/component-examples/popconfirm-description.tsx) 完整确认说明。先阅读影响范围，再决定是否继续。
- [`popconfirm.no-arrow`](../src/component-examples/popconfirm-no-arrow.tsx) 无箭头确认。查看无箭头时确认层的落点。
- [`popconfirm.async`](../src/component-examples/popconfirm-async.tsx) 异步确认与失败重试。模拟首次失败，再次确认检查恢复。
- [`popconfirm.conditional`](../src/component-examples/popconfirm-conditional.tsx) 应用判断是否需要确认。改变条件，检查调用方何时跳过确认。

### OVR-09 · 吸附抽屉 / SnapDrawer

吸附抽屉，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　拖柄、内容区与底边在同一轴上。
- 状态与动作　速度和距离决定落入哪一个高度，内容只在内部滚动。
- 中断与边界　反向滑动接管当前位移，取消回原停靠位。

推荐先试 [KSF通用能力](../src/component-examples/snap-drawer-basic.tsx)。由应用持有状态；按需接入通用KSF能力。

- `@ksf/sdk/snap-drawer`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`snap-drawer.basic`](../src/component-examples/snap-drawer-basic.tsx) KSF通用能力。由应用持有状态；按需接入通用KSF能力。

### OVR-10 · 变形浮层 / MorphPopover

变形浮层，数据及业务动作通过KSF公共组件和应用状态组织。

**设计与验收**

- 材质结构　反馈层整体浮出，短文本区内凹，发送键独立。
- 状态与动作　从原位置扩展，合拢时沿原路径收回。
- 中断与边界　重复激活沿当前姿态切换，不残留悬空焦点。

推荐先试 [按钮形变为反馈表单、发送和确认](../src/component-examples/kokonut-morph-popover.tsx)。按钮与反馈表单连续形变，模拟提交可失败重试，草稿由应用保留。

- `@ksf/sdk/morph-popover`。渲染、交互、键盘与自身资源清理。
- 应用负责传入数据、状态、事件处理及业务服务；演示数据不自动连接外部服务。
- 接入前核对 在View主题范围中渲染；按示例导入所需公共组件。 状态、请求、保存与真实业务动作由应用持有。

- [`kokonut.morph-popover`](../src/component-examples/kokonut-morph-popover.tsx) 按钮形变为反馈表单、发送和确认。按钮与反馈表单连续形变，模拟提交可失败重试，草稿由应用保留。
- [`kokonut.morph-popover-states`](../src/component-examples/kokonut-morph-popover-states.tsx) 关闭、停用与发送中。比较拒绝展开、按钮停用和提交中的面板。

### OVR-11 · 订单确认组合 / OrderReview

订单确认组合；沿固定免费原版保留布局、层次和主要交互，业务执行由应用接入。

**设计与验收**

- 材质结构　订单摘要、金额和确认动作置于同一纸面。
- 状态与动作　展开核对，再进入提交与结果。
- 中断与边界　取消不创建订单，超时保留核对入口。

推荐先试 [订单预览、吸附展开与配送总额](../src/component-examples/kokonut-smooth-drawer.tsx)。展开订单预览，核对配送费用和合计金额。 仅使用本地数据，不发送请求。

- 按示例组合。固定来源布局、动画及所属窗口内交互。
- 应用负责业务数据、请求、权限和实际执行；示例仅使用模拟状态。
- 接入前核对 通过View继承KSF主题；仅按需导入。 示例内操作使用本地模拟，真实服务由应用接入。
- 能力边界 不执行真实业务服务或持久化。

- [`kokonut.smooth-drawer`](../src/component-examples/kokonut-smooth-drawer.tsx) 订单预览、吸附展开与配送总额。展开订单预览，核对配送费用和合计金额。 仅使用本地数据，不发送请求。

## 引导与流程

每一步给出当前位置、下一步和可退出方式，返回后保留输入。校验失败定位第一个出错项，完成只由实际提交结果触发。

### NAV-05 · 步骤导航 / Steps

说明流程位置、已完成步骤和允许的跳转。

**设计与验收**

- 材质结构　编号瓷键、细连线和文字分层。
- 状态与动作　连线向前推进，完成笔画收尾，当前键回弹落座。
- 中断与边界　回退仅撤去变化部分，禁用步骤不能越过。

推荐先试 [步骤交接](../src/component-examples/steps-refraction.tsx)。跨步切换，再返回上一步，看连线与对勾依次变化。

- `@ksf/sdk/steps`。说明流程位置、已完成步骤和允许的跳转。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 步骤内容、路由和提交由应用管理；不自动启用下一步。

- [`steps.basic`](../src/component-examples/steps-basic.tsx) 基础导航与业务状态。真实可操作的导航与回调。
- [`steps.states`](../src/component-examples/steps-states.tsx) 变体与边界。紧凑、禁用、独立容器或可编辑状态。
- [`steps.error`](../src/component-examples/steps-error.tsx) 步骤错误。查看失败节点与后续未完成步骤。
- [`steps.vertical`](../src/component-examples/steps-vertical.tsx) 垂直步骤。沿纵向顺序阅读进度。
- [`steps.clickable`](../src/component-examples/steps-clickable.tsx) 可点击步骤。点击目标步骤，检查当前标记。
- [`steps.panels`](../src/component-examples/steps-panels.tsx) 面板式步骤。对照各阶段的面板和连接关系。
- [`steps.icons`](../src/component-examples/steps-icons.tsx) 自定义步骤图标。区分自定义图形与完成标记。
- [`steps.below`](../src/component-examples/steps-below.tsx) 下方标签与进度。比较标签放在下方时的进度线。
- [`steps.limited`](../src/component-examples/steps-limited.tsx) 限量显示步骤。移动到后续步骤，查看相邻阶段。
- [`steps.dots`](../src/component-examples/steps-dots.tsx) 点状步骤。通过圆点区分完成、当前与待办。
- [`steps.navigation`](../src/component-examples/steps-navigation.tsx) 导航式步骤。选择阶段并核对导航指向。
- [`steps.inline`](../src/component-examples/steps-inline.tsx) 内联步骤。在有限行高中阅读简短阶段。
- [`steps.inline-states`](../src/component-examples/steps-inline-states.tsx) 内联状态组合。核对同一行中多种状态的区别。
- [`steps.custom-markers`](../src/component-examples/steps-custom-markers.tsx) 自定义标记与尺寸。比较不同标记尺寸的对齐。
- [`steps.refraction`](../src/component-examples/steps-refraction.tsx) 步骤交接。跨步切换，再返回上一步，看连线与对勾依次变化。

### NAV-08 · 分步引导／首次使用流程 / Wizard

组合步骤内容、前后导航及完成入口。

**预研设计，尚未实现**

- 材质结构　每页一个目标，进度与退出入口固定。
- 状态与动作　上一步与下一步按方向切换，已完成项有记录。
- 中断与边界　退出可继续，回看不重复执行业务动作。

待实现。没有正式导出或可执行例子。

### NAV-09 · 页面元素引导 / GuidedTour

依次指向已有控件或内容区域，提供高亮和说明。

**设计与验收**

- 材质结构　目标留亮，说明纸片靠近操作处。
- 状态与动作　移动到下一处先定位元素，再更新指示方向。
- 中断与边界　跳过无效目标，结束或退出恢复焦点和页面状态。

推荐先试 [窗口内元素引导](../src/component-examples/guided-tour-basic.tsx)。目标高亮、步骤与完成反馈。

- `@ksf/sdk/guided-tour`。依次指向已有控件或内容区域，提供高亮和说明。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 跨窗口、跨页面持久化引导和任意遮罩形状后续评估。

- [`guided-tour.basic`](../src/component-examples/guided-tour-basic.tsx) 窗口内元素引导。目标高亮、步骤与完成反馈。
- [`guided-tour.states`](../src/component-examples/guided-tour-states.tsx) 非模态和无目标步骤。主内容可操作，目标缺失不跨窗口查找。
- [`guided-tour.nonmodal`](../src/component-examples/guided-tour-nonmodal.tsx) 非模态引导与目标操作。在引导中尝试操作目标本身。
- [`guided-tour.gap`](../src/component-examples/guided-tour-gap.tsx) 高亮边距。比较标注与目标边界的距离。
- [`guided-tour.no-target`](../src/component-examples/guided-tour-no-target.tsx) 无目标居中说明。没有目标元素时查看窗口中心的说明。
- [`guided-tour.cover`](../src/component-examples/guided-tour-cover.tsx) 步骤封面。结合封面与说明识别当前步骤。
- [`guided-tour.actions`](../src/component-examples/guided-tour-actions.tsx) 自定义前后按钮文案。根据业务文案前进或返回。
- [`guided-tour.progress`](../src/component-examples/guided-tour-progress.tsx) 自定义进度指示。对照当前步骤与自定义进度。
- [`guided-tour.render-actions`](../src/component-examples/guided-tour-render-actions.tsx) 自定义步骤操作。通过步骤内操作继续引导。
- [`guided-tour.controlled`](../src/component-examples/guided-tour-controlled.tsx) 受控步骤与外部跳转。从外部指定步骤，检查目标是否跟随。

## 按需扩展

按需导入。保留来源、许可和依赖边界，检查局部主题、失焦和关闭后的清理。候选条目没有正式调用能力，禁止虚构导入、属性或示例。

### EXT-01 · 虚拟列表 / VirtualList

为大批量条目提供可视区域渲染与定位。

**预研设计，尚未实现**

- 材质结构　行高基线稳定，空白区只用于定位。
- 状态与动作　按滚动位置换入可见行并预留少量上下缓冲。
- 中断与边界　滚动中插入数据保持锚点，聚焦项不消失。

待实现。没有正式导出或可执行例子。

### EXT-02 · 可编辑数据网格 / DataGrid

处理大量单元格、编辑、选区与复杂表格键盘交互。

**预研设计，尚未实现**

- 材质结构　表头、读数和在编单元三层清晰。
- 状态与动作　键盘定位后单格进入内槽，提交只刷新对应行。
- 中断与边界　Esc 取消编辑，失败保留原输入并标注字段。

待实现。没有正式导出或可执行例子。

### EXT-03 · 图表 / Chart

将数据按明确图形编码展示，提供文字和数据回看方式。

**预研设计，尚未实现**

- 材质结构　数据墨色优先，网格线低对比，图例明确。
- 状态与动作　悬停联动标记、读数和图例，切换序列保留坐标。
- 中断与边界　离开恢复全局，减少动态直接显示终态。

待实现。没有正式导出或可执行例子。

### EXT-04 · 上传交互 / Upload

组织待传文件、上传进度、取消与重试的界面。

**设计与验收**

- 材质结构　上传入口和逐文件进度条对齐。
- 状态与动作　选择、传输、成功或失败按文件分别推进。
- 中断与边界　取消单项不影响其他文件，失败可独立重试。

推荐先试 [接收与基础交互](../src/component-examples/upload-basic.tsx)。实际选择、条目或模拟传输。 本地模拟传输，不上传文件。

- `@ksf/sdk/upload`。组织待传文件、上传进度、取消与重试的界面。 原生属性、ref、主题和必要的键盘行为。
- 应用负责业务内容、受控状态、数据访问和持久化。
- 接入前核对 通过View或bindTheme继承KSF主题。 组件状态与业务副作用由应用管理。
- 能力边界 不提供上传服务、认证或自动持久化；目录递归、分片续传、拖动排序和图片裁剪后续按需要接入。

- [`upload.basic`](../src/component-examples/upload-basic.tsx) 接收与基础交互。实际选择、条目或模拟传输。 本地模拟传输，不上传文件。
- [`upload.states`](../src/component-examples/upload-states.tsx) 限制、失败与队列。拒绝、禁用、取消和重试按组件职责展示。 本地模拟传输，不上传文件。
- [`upload.single`](../src/component-examples/upload-single.tsx) 单文件替换。再次选择，核对队列中的文件。 本地模拟传输，不上传文件。
- [`upload.limited`](../src/component-examples/upload-limited.tsx) 数量、类型与大小限制。尝试超出限制的文件，查看拒绝原因。 本地模拟传输，不上传文件。
- [`upload.drag`](../src/component-examples/upload-drag.tsx) 拖放上传区域。将文件拖入指定区域，核对队列。 本地模拟传输，不上传文件。
- [`upload.picture`](../src/component-examples/upload-picture.tsx) 图片列表。比较图片名称和传输状态。 本地模拟传输，不上传文件。
- [`upload.card`](../src/component-examples/upload-card.tsx) 图片卡片。在缩略卡片上查看单个文件。 本地模拟传输，不上传文件。
- [`upload.circle`](../src/component-examples/upload-circle.tsx) 圆形图片卡片。检查圆形裁切与操作入口。 本地模拟传输，不上传文件。
- [`upload.manual`](../src/component-examples/upload-manual.tsx) 手动开始与队列取消。加入队列后手动开始，再中止任务。 本地模拟传输，不上传文件。
- [`upload.serial`](../src/component-examples/upload-serial.tsx) 串行传输与排队。加入多个文件，核对等待与传输的先后。 本地模拟传输，不上传文件。
- [`upload.disabled`](../src/component-examples/upload-disabled.tsx) 禁用选择与操作。查看停用时选择和移除入口。 本地模拟传输，不上传文件。
- [`upload.retry`](../src/component-examples/upload-retry.tsx) 失败、取消与重试。中止传输或模拟失败，再次尝试。 本地模拟传输，不上传文件。
- [`upload.preview`](../src/component-examples/upload-preview.tsx) 图片预览与真实队列状态。预览图片后检查队列状态没有改变。 本地模拟传输，不上传文件。
- [`kokonut.file-upload`](../src/component-examples/kokonut-file-upload.tsx) 拖入文件。固定源布局、拖放区、三路KSF队列、发丝进度、首次失败/重试及取消。 本地模拟传输，不上传文件。
- [`kokonut.file-upload-states`](../src/component-examples/kokonut-file-upload-states.tsx) 单文件、拒绝与禁用。KSF验证规则拒绝本地假文件，不清空有效队列；禁用选择与操作。 本地模拟传输，不上传文件。

### EXT-05 · 拖放与排序 / DragAndDrop

支持内容拖入、条目重排及可替代的键盘操作。

**预研设计，尚未实现**

- 材质结构　抓手与落位线分开，原位有尺寸占位。
- 状态与动作　越过目标中线后邻项让位，到边缘自动滚动。
- 中断与边界　取消归位，键盘可完成等价移动。

待实现。没有正式导出或可执行例子。

### EXT-06 · 富文本编辑 / RichTextEditor

编辑格式化文档及内嵌内容，明确文档模型和保存边界。

**预研设计，尚未实现**

- 材质结构　正文保持纸白，格式区使用紧凑瓷键。
- 状态与动作　选区驱动格式状态，修改只作用于选择范围。
- 中断与边界　撤销保留选区，组合输入期间不重建节点。

待实现。没有正式导出或可执行例子。

### EXT-07 · 代码编辑 / CodeEditor

提供源码编辑、语言支持与编辑操作。

**预研设计，尚未实现**

- 材质结构　等宽代码、行号、标注与折叠槽分列。
- 状态与动作　光标、选择和错误定位同步，语义色服从主题。
- 中断与边界　取消补全不改源文，异步诊断按版本隔离。

待实现。没有正式导出或可执行例子。

### EXT-09 · 可排序列表 / SortableList

通过拖动或键盘替代操作调整条目顺序。

**预研设计，尚未实现**

- 材质结构　稳定行键、显式抓手与窄落点线。
- 状态与动作　拖动与键盘调整使用同一位置模型，邻行补位。
- 中断与边界　Esc 恢复原序，保存失败可恢复并保留焦点。

待实现。没有正式导出或可执行例子。

### EXT-10 · Markdown编辑器 / MarkdownEditor

以Markdown原文组织连续写作、源码、分栏、阅读、表格与图片交互。

**设计与验收**

- 材质结构　正文白纸、轻工具面与独立大纲，源码等宽。
- 状态与动作　源码、阅读和预览共享文本，切换保留段落定位。
- 中断与边界　中文组合输入优先，取消查找回到原编辑位置。

推荐先试 [基础写作与四种模式](../src/component-examples/markdown-editor-basic.tsx)。即时编辑、源码、分栏和阅读共享同一正文与编辑历史。缩小窗口可试用三点菜单，撤销和重做保留在最左侧。

- `@ksf/sdk/markdown-editor`。原文编辑、选区、撤销、格式命令、四模式、大纲、查找替换、表格和资源交互。
- 应用负责数据与并发、版本采用、AI候选、文件导入与存储、关闭保护。
- 接入前核对 在View或应用主题边界内渲染；pane布局由调用方提供高度。 使用稳定documentId；onChange回填value。保存、版本和关闭保护由应用承担。 图片资源接口仅使用应用授权的目录或服务；失败结果不得伪装成已保存。
- 能力边界 实时多人协作与编辑器内Agent对话。 任意HTML/脚本执行、合并单元格的无损Markdown表示。 版本采用与业务保存不是编辑器内置行为。

- [`markdown-editor.basic`](../src/component-examples/markdown-editor-basic.tsx) 基础写作与四种模式。即时编辑、源码、分栏和阅读共享同一正文与编辑历史。缩小窗口可试用三点菜单，撤销和重做保留在最左侧。
- [`markdown-editor.tables`](../src/component-examples/markdown-editor-tables.tsx) 直接编辑Markdown表格。改单元格、行列和对齐；支持表格粘贴与撤销，可查看实际Markdown。
- [`markdown-editor.images`](../src/component-examples/markdown-editor-images.tsx) 图片失败、取消及文档切换。内存模拟图片导入，提供失败、只读及切换文档的保护示例，不上传。
- [`markdown-editor.multiple`](../src/component-examples/markdown-editor-multiple.tsx) 多编辑器与只读。同页工作稿与只读内容隔离，快捷键和编辑历史独立。
- [`markdown-editor.large`](../src/component-examples/markdown-editor-large.tsx) 长文与面板布局。载入1万、10万、100万字符样本，记录本窗口插入及绘制耗时。
