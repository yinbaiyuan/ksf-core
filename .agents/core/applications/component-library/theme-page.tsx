import {Table,type TableColumn} from '@ksf/sdk/table';
import {Heading,Text,InlineCode} from '@ksf/sdk/typography';
import {themeColors, themeColorNames, themeColorDefinitions, themeColorProperties,
  type ThemeColorName} from '@ksf/sdk/theme';

export const themeReactUsage = `import { View } from '@ksf/sdk/view';
import { themeVars } from '@ksf/sdk/theme';

export function ApplicationPanel() {
  return <View style={{ padding: 24 }}>
    <div style={{ background: themeVars.surface,
                  color: themeVars.foreground }}>应用内容</div>
  </View>;
}

/* 应用自己的 CSS 也可以直接使用变量 */
/* .my-panel {
  background: var(--ksf-color-surface);
  color: var(--ksf-color-foreground);
} */`;

export function ThemeColorTable(){
 const columns:TableColumn<{name:ThemeColorName}>[]=[{id:'role',header:'用途与变量',width:300,cell:({name})=><div><Text strong>{themeColorDefinitions[name].label}</Text><div><InlineCode>{themeColorProperties[name]}</InlineCode></div><Text size="caption" tone="muted">{themeColorDefinitions[name].usage}</Text></div>},...(['light','dark'] as const).map(mode=>({id:mode,header:mode==='light'?'浅色':'深色',width:150,cell:({name}:{name:ThemeColorName})=><span className="theme-color-value"><i aria-hidden="true" style={{background:themeColors[mode][name]}}/><InlineCode>{themeColors[mode][name]}</InlineCode></span>}))];
 return <section><Heading level={3}>颜色清单</Heading><Text as="p" tone="muted">{themeColorNames.length} 个语义名称 · SDK 同源。轻边界用于分组；交互边界用于识别控件。</Text><Table label="浅深主题颜色表格" rows={themeColorNames.map(name=>({name}))} columns={columns} getId={row=>row.name} size="small" pagination={false}/></section>;
}
