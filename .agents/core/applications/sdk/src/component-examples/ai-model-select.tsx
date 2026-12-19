import { AIModelSelect } from '@ksf/sdk/ai-model-select';
import { useState } from 'react';
import { models } from '@ksf/sdk/component-examples/ai-task-demo';
export default function Example() {
  const [value, set] = useState<string>();
  return <AIModelSelect models={models} inherited="editor" value={value} onChange={set} />;
}
