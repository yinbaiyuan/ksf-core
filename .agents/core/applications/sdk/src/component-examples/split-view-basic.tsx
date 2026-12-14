import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { SplitView } from '@ksf/sdk/split-view';
import { Button } from '@ksf/sdk/button';
const scenes = [
  ['清晨', '06:30', '轻柔唤醒', '卧室窗帘打开 30%，床头灯在十分钟内渐亮。', '窗帘电机', '床头灯'],
  ['归家', '18:00', '迎接归来', '门锁开启后，点亮玄关和客厅的灯。', '玄关灯', '客厅灯'],
  ['晚安', '22:30', '准备入睡', '调低床头灯的亮度，关闭客厅空调。', '床头灯', '空调'],
];
const initial = [23, 52, 25];
export function SplitViewBasicExample() {
  const [sizes, resize] = useState(initial),
    [collapsed, fold] = useState<string[]>([]),
    [active, select] = useState(0);
  const [name, time, title, body, ...devices] = scenes[active];
  const visible = sizes.map((v, i) => (collapsed.includes(['directory', 'content', 'properties'][i]) ? 0 : v));
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <div className="ka-row">
          <Button
            size="small"
            onClick={() =>
              fold((v) =>
                v.includes('directory') ? v.filter((id) => id !== 'directory') : [...v, 'directory'],
              )
            }
          >
            {collapsed.includes('directory') ? '展开目录' : '收起目录'}
          </Button>
          <Button
            size="small"
            onClick={() => {
              resize(initial);
              fold([]);
            }}
          >
            重置布局
          </Button>
        </div>
        <code>
          {visible.map((v) => Math.round((v * 100) / visible.reduce((a, b) => a + b, 0)) + '%').join(' / ')}
        </code>
      </div>
      <SplitView
        className="ka-frame ka-split"
        style={{ height: 196 }}
        sizes={sizes}
        onSizesChange={resize}
        collapsed={collapsed}
        onCollapsedChange={fold}
        panels={[
          {
            id: 'directory',
            label: '场景目录',
            minSize: 56,
            collapsible: true,
            content: (
              <div className="ka-list">
                <small>场景</small>
                {scenes.map(([label], i) => (
                  <button type="button" key={label} aria-pressed={i === active} onClick={() => select(i)}>
                    {label}
                  </button>
                ))}
              </div>
            ),
          },
          {
            id: 'content',
            label: '场景详情',
            minSize: 90,
            content: (
              <div className="ka-sheet" key={name}>
                <code>{time}</code>
                <strong>{title}</strong>
                <div>{body}</div>
              </div>
            ),
          },
          {
            id: 'properties',
            label: '联动设备',
            minSize: 62,
            collapsible: true,
            content: (
              <div className="ka-list">
                <small>设备</small>
                {devices.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
