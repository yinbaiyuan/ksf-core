import { AIMaterialList } from '@ksf/sdk/ai-material-list';
import { useState } from 'react';
import { snapshot } from '@ksf/sdk/component-examples/ai-task-demo';
export default function Example() {
  const [info, set] = useState('');
  return (
    <div className="ksf-ai-block">
      <AIMaterialList
        items={snapshot().blocks}
        issues={{ 0: '已有 v2，当前仍引用 v1' }}
        onLocate={(m) => set(m.source + ' · ' + m.range)}
      />
      <span role="status">{info}</span>
    </div>
  );
}
