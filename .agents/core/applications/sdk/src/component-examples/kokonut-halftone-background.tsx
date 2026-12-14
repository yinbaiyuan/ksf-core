import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { Button } from '@ksf/sdk/button';
import { BackgroundEffect } from '@ksf/sdk/background-effect';
import { ToggleGroup } from '@ksf/sdk/toggle-group';
export default function Example() {
  const [paused, toggle] = useState(false),
    [mode, set] = useState('标准');
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <ToggleGroup
          size="small"
          label="网点密度"
          value={mode}
          onValueChange={set}
          options={['细密', '标准', '粗粒'].map((value) => ({ label: value, value }))}
        />
        <Button size="small" aria-pressed={paused} onClick={() => toggle((v) => !v)}>
          {paused ? '继续背景' : '暂停背景'}
        </Button>
      </div>
      <div className="ka-frame">
        <BackgroundEffect
          mode="halftone"
          height={224}
          label="半调印刷与放大镜"
          density={mode === '细密' ? 1.6 : mode === '粗粒' ? 0.65 : 1}
          paused={paused}
        >
          <div className="ka-print">
            <code>KSF / 06</code>
            <strong>光的刻度</strong>
            <span>半调印刷</span>
          </div>
        </BackgroundEffect>
      </div>
    </div>
  );
}
