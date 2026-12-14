import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { Button } from '@ksf/sdk/button';
import { BackgroundEffect } from '@ksf/sdk/background-effect';
export default function Example() {
  const [paused, setPaused] = useState(false),
    [run, setRun] = useState(0);
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <small>划过流线留下尾迹，点击吹起阵风。</small>
        <div className="ka-row">
          <Button size="small" aria-pressed={paused} onClick={() => setPaused((v) => !v)}>
            {paused ? '继续背景' : '暂停背景'}
          </Button>
          <Button
            size="small"
            onClick={() => {
              setPaused(false);
              setRun((n) => n + 1);
            }}
          >
            重新生成
          </Button>
        </div>
      </div>
      <div className="ka-frame">
        <BackgroundEffect label="风经过的地方" mode="flow" key={run} paused={paused}>
          <div className="ka-inscription">风经过的地方</div>
        </BackgroundEffect>
      </div>
    </div>
  );
}
