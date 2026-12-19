import { AIContextPreview } from '@ksf/sdk/ai-context-preview';
import { snapshot } from '@ksf/sdk/component-examples/ai-task-demo';
export default function Example() {
  return <AIContextPreview snapshot={snapshot()} />;
}
