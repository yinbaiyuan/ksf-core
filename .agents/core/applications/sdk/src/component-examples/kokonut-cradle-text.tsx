import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { Button } from '@ksf/sdk/button';
import { AnimatedText } from '@ksf/sdk/animated-text';
export default function Example() {
  const [paused, toggle] = useState(false),
    [run, setRun] = useState(0);
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <div className="ka-row">
          <Button size="small" aria-pressed={paused} onClick={() => toggle((v) => !v)}>
            {paused ? '继续动效' : '暂停动效'}
          </Button>
          <Button
            size="small"
            onClick={() => {
              toggle(false);
              setRun((v) => v + 1);
            }}
          >
            重新演示
          </Button>
        </div>
        <small>拨动任意文字</small>
      </div>
      <div className="ka-stage ka-cradle">
        <AnimatedText key={run} text="让想法碰撞" effect="cradle" paused={paused} words={[]} />
      </div>
    </div>
  );
}
