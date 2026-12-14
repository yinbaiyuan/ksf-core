import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { StackPanel, type StackPage } from '@ksf/sdk/stack-panel';
export default function Example() {
  const [path, set] = useState<readonly string[]>(['home']),
    [room, select] = useState('客厅'),
    [alerts, toggle] = useState(true);
  const pages: StackPage[] = [
    {
      id: 'home',
      title: '家庭设置',
      sections: [
        {
          rows: [
            { id: 'location', label: '默认房间', detail: room, to: 'rooms' },
            { id: 'notice', label: '消息通知', detail: alerts ? '开启' : '关闭', to: 'notifications' },
            { id: 'about', label: '家庭成员', to: 'members' },
          ],
        },
      ],
    },
    {
      id: 'rooms',
      title: '默认房间',
      sections: [
        {
          rows: ['客厅', '书房', '卧室'].map((v) => ({
            id: v,
            label: v,
            selected: room === v,
            onSelect: () => select(v),
          })),
        },
      ],
    },
    {
      id: 'notifications',
      title: '消息通知',
      sections: [
        {
          rows: [{ id: 'enable', label: '设备离线提醒', checked: alerts, onSelect: () => toggle((v) => !v) }],
          footer: '仅修改此处的示例设置。',
        },
      ],
    },
    {
      id: 'members',
      title: '家庭成员',
      sections: [
        {
          rows: [
            { id: 'admin', label: '小林', detail: '管理员' },
            { id: 'user', label: '小周', detail: '成员' },
          ],
        },
      ],
    },
  ];
  return (
    <div className="ksf-atlas">
      <StackPanel
        label="家庭设置示例"
        rootId="home"
        path={path}
        onPathChange={set}
        pages={pages}
        style={{ maxWidth: '100%' }}
      />
    </div>
  );
}
