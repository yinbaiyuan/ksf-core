import '@ksf/sdk/component-examples/catalog-examples.css';
import { useRef, useState } from 'react';
import { ScrollArea } from '@ksf/sdk/scroll-area';
import { Button } from '@ksf/sdk/button';
const log = [
  ['06:30', '卧室窗帘', '打开 30%'],
  ['06:35', '床头灯', '渐亮'],
  ['07:10', '咖啡机', '预热完成'],
  ['08:30', '门锁', '已上锁'],
  ['12:00', '扫地机', '清扫完成'],
  ['15:20', '新风', '已开启'],
  ['17:40', '客厅窗帘', '已关闭'],
  ['18:02', '玄关灯', '已开启'],
  ['19:10', '投影仪', '影院模式'],
  ['20:15', '客厅灯', '调暗'],
  ['22:30', '空调', '已关闭'],
];
export function ScrollAreaBasicExample() {
  const ref = useRef<HTMLDivElement>(null),
    [percent, update] = useState(0);
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <strong>设备日志</strong>
        <div className="ka-row">
          <code>{percent}%</code>
          <Button
            size="small"
            onClick={() => {
              const el = ref.current;
              if (el) el.scrollTo({ top: percent === 100 ? 0 : el.scrollHeight });
            }}
          >
            {percent === 100 ? '回到开头' : '跳到最新'}
          </Button>
        </div>
      </div>
      <div className="ka-frame">
        <div className="ka-progress" style={{ transform: 'scaleX(' + percent / 100 + ')' }} />
        <ScrollArea
          ref={ref}
          style={{ height: 178 }}
          label="设备日志"
          onScroll={(e) => {
            const el = e.currentTarget;
            update(Math.round((100 * el.scrollTop) / Math.max(1, el.scrollHeight - el.clientHeight)));
          }}
        >
          {log.map(([time, item, state]) => (
            <div key={time} className="ka-entry">
              <code>{time}</code>
              {item}
              <small>{state}</small>
            </div>
          ))}
        </ScrollArea>
      </div>
    </div>
  );
}
