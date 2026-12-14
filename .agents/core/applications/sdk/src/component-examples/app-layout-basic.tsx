import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { AppLayout } from '@ksf/sdk/app-layout';
import { Button } from '@ksf/sdk/button';
const rooms = [
  ['客厅', '落地灯', '新风机', '窗帘'],
  ['卧室', '阅读灯', '加湿器'],
  ['书房', '台灯', '空调', '净化器'],
];
export function AppLayoutBasicExample() {
  const [collapsed, set] = useState(false),
    [index, select] = useState(0);
  const [room, ...devices] = rooms[index];
  return (
    <div className="ksf-atlas">
      <AppLayout
        className="ka-frame"
        sidebarWidth={96}
        sidebarCollapsed={collapsed}
        sidebarLabel="房间"
        header={
          <div className="ka-bar">
            <strong>家庭设备</strong>
            <Button size="small" aria-expanded={!collapsed} onClick={() => set((v) => !v)}>
              {collapsed ? '展开导航' : '收起导航'}
            </Button>
          </div>
        }
        sidebar={
          <div className="ka-list">
            {rooms.map(([name], i) => (
              <button type="button" aria-pressed={i === index} key={name} onClick={() => select(i)}>
                {name}
              </button>
            ))}
          </div>
        }
        footer={room + ' · 共 ' + devices.length + ' 台'}
      >
        <div className="ka-devices">
          {devices.map((name, i) => (
            <div className="ka-entry" key={name}>
              <code>0{i + 1}</code>
              {name}
              <small>在线</small>
            </div>
          ))}
        </div>
      </AppLayout>
    </div>
  );
}
