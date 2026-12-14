import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { Heading, Text, InlineCode } from '@ksf/sdk/typography';
import { ToggleGroup } from '@ksf/sdk/toggle-group';
import { themeMetrics } from '@ksf/sdk/theme';
function measure(role: 'body' | 'small' | 'h1' | 'h3') {
  return parseFloat(themeMetrics[`type-${role}`]) + ' / ' + parseFloat(themeMetrics[`leading-${role}`]);
}
export function TypographyBasicExample() {
  const [mode, set] = useState('中文');
  const numbers = mode === '数字';
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <ToggleGroup
          label="排版样本"
          size="small"
          value={mode}
          options={['中文', '数字'].map((value) => ({ value, label: value }))}
          onValueChange={set}
        />
        <small>字号 / 行高 · px</small>
      </div>
      <div className="ka-type">
        <div>
          <Heading level={1}>{numbers ? '06:30 — 08:15' : '晨光照进客厅'}</Heading>
          <code>{measure('h1')}</code>
        </div>
        <div>
          <Heading level={3}>{numbers ? '24.5 °C · 56%' : '唤醒场景'}</Heading>
          <code>{measure('h3')}</code>
        </div>
        <div>
          <Text>{numbers ? '色温 3,500 K，亮度 60%' : '日出后，窗帘缓缓拉开。'}</Text>
          <code>{measure('body')}</code>
        </div>
        <div>
          <Text size="small" tone="muted">
            {numbers ? '12.13  08:00  已执行' : '已同步至 '} {!numbers && <InlineCode>KSF</InlineCode>}
          </Text>
          <code>{measure('small')}</code>
        </div>
      </div>
    </div>
  );
}
