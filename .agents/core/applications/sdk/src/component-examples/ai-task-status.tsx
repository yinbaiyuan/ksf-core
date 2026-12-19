import { AITaskStatus } from '@ksf/sdk/ai-task-status';
import { useState } from 'react';
import { Button } from '@ksf/sdk/button';
import { demoTask } from '@ksf/sdk/component-examples/ai-task-demo';
export default function Example() {
  const [index, set] = useState(0);
  const states = [
    'queued',
    'running',
    'retry_wait',
    'failed',
    'reconciling',
    'succeeded',
    'cancelled',
  ] as const;
  return (
    <div className="ksf-ai-block">
      <AITaskStatus task={demoTask(states[index])} />
      <Button onClick={() => set((index + 1) % states.length)}>下一状态</Button>
    </div>
  );
}
