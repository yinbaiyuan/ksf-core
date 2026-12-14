import { useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@ksf/sdk/button';
import { SearchField } from '@ksf/sdk/search-field';
import { TextField } from '@ksf/sdk/text-field';
import { PasswordField } from '@ksf/sdk/password-field';
import { TagsInput } from '@ksf/sdk/tags-input';
import { ToggleGroup } from '@ksf/sdk/toggle-group';
import { Select } from '@ksf/sdk/select';
import { Switch } from '@ksf/sdk/switch';
import { DatePicker } from '@ksf/sdk/date-picker';
import { TimePicker } from '@ksf/sdk/time-picker';
import { Checkbox } from '@ksf/sdk/checkbox';
import { ChevronDown } from 'lucide-react';

const dimensions = { small: 24, medium: 32, large: 40 };
const names = { small: 'S · 紧凑', medium: 'M · 常规', large: 'L · 宽松' };
type Size = keyof typeof dimensions;
const targets =
  '.ksf-button,.ksf-input-container,.ksf-select,.ksf-choice-trigger,.ksf-segmented,.ksf-tags-input,.ksf-date-field,.ksf-switch-field,.ksf-checkbox-label';
function Sample({
  size,
  more,
  busy,
  disabled,
}: {
  size: Size;
  more: boolean;
  busy: boolean;
  disabled: boolean;
}) {
  const node = useRef<HTMLElement>(null);
  const [status, report] = useState('');
  const [saved, save] = useState(0);
  const props = { size, disabled };
  const expected = dimensions[size];
  useLayoutEffect(() => {
    const root = node.current;
    if (!root) return;
    function read() {
      if (!root) return;
      const misses: string[] = [];
      let count = 0,
        wrapped = 0;
      for (const lane of root.querySelectorAll<HTMLElement>('[data-ksf-size-row]')) {
        const origin = lane.getBoundingClientRect().top;
        const rows: DOMRect[] = [];
        for (const cell of lane.children) {
          const control = cell.matches(targets) ? cell : cell.querySelector(targets);
          if (!control) {
            misses.push('缺少测量对象');
            continue;
          }
          // The keycap can move under the pointer. Measure its fixed hit area during contact.
          const contact =
            control instanceof HTMLElement &&
            control.offsetParent === lane &&
            getComputedStyle(control).transform !== 'none';
          const rect = contact
            ? new DOMRect(0, origin + control.offsetTop, control.offsetWidth, control.offsetHeight)
            : control.getBoundingClientRect();
          const title =
            control.querySelector('[aria-label]')?.getAttribute('aria-label') ||
            control.getAttribute('aria-label') ||
            control.textContent?.trim() ||
            '控制项';
          if (control.matches('.ksf-tags-input') && rect.height > expected) {
            const parts = [...control.children].map((n) => n.getBoundingClientRect()).filter((r) => r.height);
            if (parts.some((r) => r.top >= parts[0].bottom - 0.1)) {
              wrapped++;
              continue;
            }
          }
          count++;
          if (Math.abs(rect.height - expected) > 0.01) misses.push(title + ' ' + rect.height.toFixed(1));
          // A row is a set of overlapping boxes, independent of gap and of previous rows' heights.
          const row = rows.find((r) => r.bottom > rect.top && rect.bottom > r.top);
          if (!row) rows.push(rect);
          else if (Math.abs(row.top - rect.top) > 0.1 || Math.abs(row.bottom - rect.bottom) > 0.1)
            misses.push(title + ' 未对齐');
        }
        const marks = rows.flatMap((r) => [r.top - origin, r.bottom - origin - 1]);
        lane.style.setProperty(
          '--ruler-lines',
          marks
            .map((y) => 'linear-gradient(#2183fb7d,#2183fb7d) 0 ' + y + 'px / 100% 1px no-repeat')
            .join(',') || 'none',
        );
      }
      report(
        misses.length
          ? '需检查 · ' + misses.join('，')
          : count + ' 项等高' + (wrapped ? ' · ' + wrapped + ' 项多行' : ''),
      );
    }
    const watch = new ResizeObserver(read);
    for (const n of root.querySelectorAll(targets)) watch.observe(n);
    watch.observe(root);
    read();
    return () => watch.disconnect();
  }, [more, expected, disabled, busy]);
  return (
    <section className="ruler-section" data-bench={size} ref={node}>
      <header>
        <h2>
          {names[size]} <small>{expected} px</small>
        </h2>
        <output data-pass={status.includes('项等高')}>{status}</output>
      </header>
      <div data-ksf-size-row={size}>
        <SearchField
          {...props}
          aria-label={names[size] + '搜索'}
          placeholder="搜索任务"
          searchPosition="start"
          clearable
        />
        <Select
          {...props}
          aria-label={names[size] + '项目'}
          defaultValue="product"
          options={[
            { label: '产品设计', value: 'product' },
            { label: '交付准备', value: 'delivery' },
          ]}
        />
        <ToggleGroup
          {...props}
          label={names[size] + '时间范围'}
          options={[
            { value: 'day', label: '日' },
            { value: 'week', label: '周' },
            { value: 'month', label: '月' },
          ]}
        />
        <Button {...props} variant="solid" tone="primary" loading={busy} onClick={() => save((n) => n + 1)}>
          保存
        </Button>
      </div>
      {more && (
        <>
          <div data-ksf-size-row={size}>
            <TextField {...props} aria-label={names[size] + '任务名'} defaultValue="核对清单" clearable />
            <PasswordField
              {...props}
              aria-label={names[size] + '密码示例'}
              placeholder="示例输入"
              autoComplete="off"
            />
            <TagsInput
              {...props}
              aria-label={names[size] + '标签'}
              placeholder="添加标签"
              defaultValue={['设计']}
            />
          </div>
          <div data-ksf-size-row={size}>
            <DatePicker {...props} aria-label={names[size] + '日期'} placeholder="计划日期" />
            <TimePicker {...props} aria-label={names[size] + '时间'} placeholder="计划时间" />
            <Checkbox disabled={disabled} label="标记" />
            <Switch
              disabled={disabled}
              label={names[size] + '提醒'}
              size={size === 'small' ? 'small' : 'medium'}
              defaultChecked
            />
          </div>
        </>
      )}
      {saved > 0 && <p role="status">本地示例已响应 {saved} 次</p>}
    </section>
  );
}
export default function SizeBench() {
  const [more, expand] = useState(false),
    [busy, load] = useState(false),
    [disabled, disable] = useState(false),
    [guides, lines] = useState(true);
  return (
    <div className="component-ruler" data-guides={guides}>
      <p>
        量可见外框，含边线和内边距。蓝线标出每排的上下边缘。可输入、清除、换项或缩窄窗口，读数会随实际布局更新。
      </p>
      <div className="ruler-options" data-ksf-size-row="medium">
        <Checkbox label="对齐线" checked={guides} onCheckedChange={lines} />
        <Checkbox label="加载中" checked={busy} onCheckedChange={load} />
        <Checkbox label="禁用" checked={disabled} onCheckedChange={disable} />
        <Button icon={<ChevronDown />} aria-expanded={more} onClick={() => expand(!more)}>
          {more ? '收起补充控件' : '展开补充控件'}
        </Button>
      </div>
      {(['small', 'medium', 'large'] as const).map((size) => (
        <Sample key={size} {...{ size, more, busy, disabled }} />
      ))}
      <p>
        复选框与开关量整行，轨道和勾线保持各自比例。标签换行时按内容增高，不纳入单行统计。这里的保存只更新当前示例。
      </p>
    </div>
  );
}
