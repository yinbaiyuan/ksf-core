import '@ksf/sdk/component-examples/catalog-examples.css';
import { useRef, useState } from 'react';
import { Affix } from '@ksf/sdk/affix';
import { ScrollArea } from '@ksf/sdk/scroll-area';
import { Button } from '@ksf/sdk/button';
export function AffixBasicExample() {
  const ref = useRef<HTMLDivElement>(null),
    [pinned, set] = useState(false);
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <strong>交付清单</strong>
        <Button size="small" onClick={() => ref.current?.scrollTo({ top: pinned ? 0 : 126 })}>
          {pinned ? '回到顶部' : '试试吸附'}
        </Button>
      </div>
      <ScrollArea label="交付清单" className="ka-frame" ref={ref} style={{ height: 180 }}>
        <div className="ka-cover">全屋智能 · 现场验收</div>
        <Affix container={ref} onPinnedChange={set} className="ka-pin">
          <strong>检查项目</strong>
          <small>{pinned ? '已吸附' : '向下滚动'}</small>
        </Affix>
        {['玄关感应', '客厅调光', '卧室遮光', '厨房照明', '书房新风', '卫生间排风', '阳台监测', '全屋离家'].map(
          (task, i) => (
            <div className="ka-entry" key={task}>
              <code>0{i + 1}</code>
              {task}
              <small>{i < 5 ? '已核对' : '待核对'}</small>
            </div>
          ),
        )}
      </ScrollArea>
    </div>
  );
}
