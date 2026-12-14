import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { Divider } from '@ksf/sdk/divider';
import { ToggleGroup } from '@ksf/sdk/toggle-group';
export function DividerBasicExample() {
  const [style, set] = useState('虚线');
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <ToggleGroup
          size="small"
          label="分隔线样式"
          value={style}
          onValueChange={set}
          options={['实线', '虚线', '点线'].map((value) => ({ value, label: value }))}
        />
        <small>水平与垂直</small>
      </div>
      <div className="ka-sheet ka-frame">
        <div>
          现场记录
          <Divider orientation="vertical" />
          12 月 13 日
        </div>
        <Divider
          decorative={false}
          variant={style === '实线' ? 'solid' : style === '虚线' ? 'dashed' : 'dotted'}
          labelPosition="start"
        >
          待确认
        </Divider>
        <div className="ka-bar">
          玄关夜灯亮度<code>15%</code>
        </div>
      </div>
    </div>
  );
}
