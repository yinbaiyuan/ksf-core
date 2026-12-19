import { AITaskControls } from '@ksf/sdk/ai-task-controls';
import { useState } from 'react';
import { AITaskStatus } from '@ksf/sdk/ai-task-status';
import { demoTask } from '@ksf/sdk/component-examples/ai-task-demo';
export default function Example() {
  const [task, set] = useState(() => demoTask('running'));
  return (
    <div className="ksf-ai-block">
      <AITaskStatus task={task} />
      <AITaskControls
        task={task}
        onStop={() => set({ ...task, status: 'cancelled', stopState: 'pending' })}
        onCheck={() => set({ ...demoTask('cancelled', '', task.aiTaskId), stopState: 'confirmed' })}
        onRetry={() => set(demoTask('running', '', crypto.randomUUID()))}
      />
    </div>
  );
}
