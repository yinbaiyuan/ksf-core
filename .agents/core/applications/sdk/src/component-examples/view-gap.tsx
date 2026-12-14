import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { View } from '@ksf/sdk/view';
import { Slider } from '@ksf/sdk/slider';
import { ToggleGroup } from '@ksf/sdk/toggle-group';
export function ViewGapExample() {
  const [gap, setGap] = useState(12),
    [direction, set] = useState('row');
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <ToggleGroup
          size="small"
          label="排列方向"
          options={[
            { value: 'row', label: '横向' },
            { value: 'column', label: '纵向' },
          ]}
          value={direction}
          onValueChange={set}
        />
        <code>gap · {gap} px</code>
      </div>
      <div className="ka-stage">
        <View className="ka-tracks" direction={direction === 'row' ? 'row' : 'column'} gap={gap}>
          {['玄关', '客厅', '卧室'].map((label) => (
            <div key={label}>{label}</div>
          ))}
        </View>
      </div>
      <Slider
        label="容器间距"
        min={0}
        max={24}
        step={4}
        value={gap}
        onValueChange={setGap}
        formatValue={(v) => v + ' px'}
      />
    </div>
  );
}
