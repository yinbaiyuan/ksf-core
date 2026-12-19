import { AIRunButton } from '@ksf/sdk/ai-run-button';
import { useState } from 'react';
export default function Example() {
  const [count, set] = useState(0);
  return (
    <div className="ksf-ai-action">
      <AIRunButton
        onRun={async () => {
          await new Promise((r) => setTimeout(r, 700));
          set((n) => n + 1);
        }}
      />
      <span role="status">已受理 {count} 次</span>
    </div>
  );
}
