import { useState } from 'react';
import { StackPanel, type StackPage } from '@ksf/sdk/stack-panel';
const pages: readonly StackPage[] = [
  {
    id: 'root',
    title: '家庭设置',
    sections: [
      {
        rows: [
          { id: 'open', label: '进入房间', to: 'child' },
          { id: 'disabled', label: '成员管理', to: 'child', disabled: true },
        ],
      },
    ],
  },
  { id: 'child', title: '房间', sections: [{ rows: [{ id: 'value', label: '默认房间', detail: '客厅' }] }] },
];
export default function Example() {
  const [intents, setIntents] = useState(0);
  return (
    <div style={{ display: 'grid', gap: 16, width: '100%' }}>
      <StackPanel
        label="拦截页面切换"
        pages={pages}
        rootId="root"
        path={['root']}
        onPathChange={() => setIntents((v) => v + 1)}
      />
      <p role="status">已尝试 {intents} 次。示例应用拦截了页面切换，仍停留在家庭设置。</p>
      <StackPanel label="无可用页面" pages={[]} rootId="missing" path={[]} onPathChange={() => {}} />
    </div>
  );
}
