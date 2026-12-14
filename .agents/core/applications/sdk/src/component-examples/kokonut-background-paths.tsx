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
        <small>移动指针，让线条从两侧绕开。</small>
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
        <BackgroundEffect label="线条的方向" mode="paths" key={run} paused={paused}>
          <div className="ka-inscription">线条的方向</div>
        </BackgroundEffect>
      </div>
    </div>
  );
}
