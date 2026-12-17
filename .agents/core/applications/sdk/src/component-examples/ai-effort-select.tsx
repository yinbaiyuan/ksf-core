import { AIEffortSelect } from '@ksf/sdk/ai-effort-select';
import { useState } from 'react';
import type { AIReasoningEffort } from '@ksf/sdk/ai-tasks';
import { models } from '@ksf/sdk/component-examples/ai-task-demo';
export default function Example() {
  const [value, set] = useState<AIReasoningEffort>();
  return <AIEffortSelect model={models[0]} value={value} onChange={set} />;
}
