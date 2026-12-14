import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { BentoGrid, type BentoWidget } from '@ksf/sdk/bento-grid';
import { Button } from '@ksf/sdk/button';
function Bars() {
  return (
    <div className="ka-bars" aria-label="过去 12 小时能耗走势">
      {[18, 26, 34, 24, 50, 46, 68, 84, 60, 90, 78, 96].map((n, i) => (
        <i key={i} style={{ height: n + '%' }} />
      ))}
    </div>
  );
}
const widgets: BentoWidget[] = [
  {
    id: 'energy',
    columns: 4,
    title: '今日用电',
    content: (
      <div className="ka-stat">
        <strong>
          8.6 <small>kWh</small>
        </strong>
        <Bars />
      </div>
    ),
  },
  {
    id: 'temp',
    columns: 2,
    title: '室内温度',
    content: (
      <div className="ka-stat">
        <strong>
          24.5 <small>°C</small>
        </strong>
        <small>客厅</small>
      </div>
    ),
  },
  {
    id: 'online',
    columns: 2,
    title: '在线设备',
    content: (
      <div className="ka-stat">
        <strong>
          28 <small>/ 30</small>
        </strong>
        <small>2 台离线</small>
      </div>
    ),
  },
  {
    id: 'next',
    columns: 4,
    title: '下一场景',
    content: (
      <div className="ka-stat">
        <strong>22:30</strong>
        <small>晚安 · 关闭客厅灯</small>
      </div>
    ),
  },
];
export default function Example() {
  const [order, set] = useState<readonly BentoWidget[]>(widgets);
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <Button size="small" onClick={() => set(widgets)}>
          重置部件
        </Button>
        <small>示例数据 · {order.length} 个部件</small>
      </div>
      <BentoGrid label="全屋概览" rowHeight={144} widgets={order} onWidgetsChange={set} />
    </div>
  );
}
