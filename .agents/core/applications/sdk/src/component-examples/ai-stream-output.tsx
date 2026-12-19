import { AIStreamOutput } from '@ksf/sdk/ai-stream-output';
import { useState } from 'react';
import { Button } from '@ksf/sdk/button';
import { demoTask } from '@ksf/sdk/component-examples/ai-task-demo';
export default function Example() {
  const [show, set] = useState(true);
  const task = demoTask('running');
  if (!show) task.execution.attempts[0].streamMode = 'final-only';
  return (
    <div className="ksf-ai-block">
      <AIStreamOutput
        task={task}
        preview={show ? { aiTaskId: 'demo', attemptId: 'demo-1', text: '夜里起身，脚边亮起…' } : undefined}
      />
      <Button onClick={() => set(!show)}>切换输出模式</Button>
    </div>
  );
}
