import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { Space } from '@ksf/sdk/space';
import { ToggleGroup } from '@ksf/sdk/toggle-group';
import { Button } from '@ksf/sdk/button';
export function SpaceBasicExample() {
  const [mode, set] = useState('12 px'),
    [count, change] = useState(100);
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <ToggleGroup
          label="按钮间距"
          size="small"
          value={mode}
          onValueChange={set}
          options={['紧凑', '8 px', '12 px', '20 px'].map((value) => ({ value, label: value }))}
        />
        <small>缩放</small>
      </div>
      <div className="ka-stage ka-space">
        <Space compact={mode === '紧凑'} gap={mode === '紧凑' ? 0 : parseInt(mode)}>
          <Button aria-label="缩小" disabled={count <= 50} onClick={() => change((n) => n - 10)}>
            −
          </Button>
          <Button aria-label="重置为百分之百" onClick={() => change(100)}>
            {count}%
          </Button>
          <Button aria-label="放大" disabled={count >= 150} onClick={() => change((n) => n + 10)}>
            ＋
          </Button>
        </Space>
        <div className="ka-ruler" style={{ transform: 'scaleX(' + count / 100 + ')' }} />
      </div>
    </div>
  );
}
