import { Accordion } from '@ksf/sdk/accordion';
import { AIPrompt } from '@ksf/sdk/ai-prompt';
import { Button } from '@ksf/sdk/button';
import { Calendar } from '@ksf/sdk/calendar';
import { Checkbox } from '@ksf/sdk/checkbox';
import { ColorPicker } from '@ksf/sdk/color-picker';
import { Dial } from '@ksf/sdk/dial';
import { Dialog } from '@ksf/sdk/dialog';
import { Drawer } from '@ksf/sdk/drawer';
import { NumberField } from '@ksf/sdk/number-field';
import { OTPInput } from '@ksf/sdk/otp-input';
import { Pagination } from '@ksf/sdk/pagination';
import { Popover } from '@ksf/sdk/popover';
import { Progress } from '@ksf/sdk/progress';
import { RadioGroup } from '@ksf/sdk/radio-group';
import { Rating } from '@ksf/sdk/rating';
import { SearchField } from '@ksf/sdk/search-field';
import { Select } from '@ksf/sdk/select';
import { SlideToConfirm } from '@ksf/sdk/motion-button';
import { Slider } from '@ksf/sdk/slider';
import { Steps } from '@ksf/sdk/steps';
import { Switch } from '@ksf/sdk/switch';
import { Table, type TableColumn } from '@ksf/sdk/table';
import { Tabs } from '@ksf/sdk/tabs';
import { TagsInput } from '@ksf/sdk/tags-input';
import { TextField } from '@ksf/sdk/text-field';
import { TimePicker } from '@ksf/sdk/time-picker';
import { Toast } from '@ksf/sdk/toast';
import { ToggleGroup } from '@ksf/sdk/toggle-group';
import { TreeView } from '@ksf/sdk/tree-view';
import { useLayoutEffect, useState, useRef, type ReactNode, type CSSProperties } from 'react';
import { ThemeToggle } from '@ksf/sdk/theme-toggle';
import './sample-desk.css';
import { usePreview } from './preview-queue';
import { componentContracts } from '@ksf/sdk/component-catalog';
import { catalogItems, type CatalogItem } from './catalog';
import type { LibraryController } from './library-controller';

const quickRows = ['table', 'button', 'tabs', 'dialog', 'calendar', 'ai-prompt'].map((section) => {
  const item = catalogItems.find((i) => i.available?.section === section)!;
  return { item, count: componentContracts.find((contract) => contract.id === item.id)!.examples.length };
});
const highest = Math.max(...quickRows.map((row) => row.count));
function QuickTable({ choose }: { choose: (item: CatalogItem) => void }) {
  const columns: TableColumn<(typeof quickRows)[number]>[] = [
    {
      id: 'label',
      header: '组件',
      width: 106,
      cell: (row) => (
        <button
          type="button"
          className="quick-link"
          aria-label={'打开 ' + row.item.name + ' 示例'}
          onClick={() => choose(row.item)}
        >
          {row.item.label}
        </button>
      ),
    },
    {
      id: 'examples',
      header: '示例数',
      align: 'end',
      sort: (a, b) => a.count - b.count,
      cell: (row) => (
        <span className="quick-count">
          <i aria-hidden="true">
            <i style={{ width: (row.count / highest) * 100 + '%' }} />
          </i>
          {row.count}
        </span>
      ),
    },
  ];
  return (
    <Table
      label="常用组件示例数"
      size="small"
      rows={quickRows}
      columns={columns}
      getId={(row) => row.item.id}
    />
  );
}

function ResetMark() {
  return (
    <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" className="bench-reset-mark">
      <path
        d="M3 8a6 6 0 1 1 1 4M3 3v5h5"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
    </svg>
  );
}
const initial = [
  { id: 1, name: '产品设计评审', date: '2026-12-15', state: '进行中' },
  { id: 2, name: '客厅照明方案', date: '2026-12-17', state: '待确认' },
  { id: 3, name: '交互原型走查', date: '2026-12-18', state: '已完成' },
  { id: 4, name: '新设备接入', date: '2026-12-19', state: '待确认' },
  { id: 5, name: '体验反馈整理', date: '2026-12-22', state: '进行中' },
  { id: 6, name: '书房情景验证', date: '2026-12-23', state: '已完成' },
] as const;

type Row = { id: number; name: string; state: string; date: string; checks: boolean[]; archived: boolean };
const access = ['仅自己', '项目成员', '团队成员', '所有人'];
const colors = ['#344360', '#245ef5', '#725bdd', '#069988', '#ed902d', '#f06162'];
const priorities = ['普通', '重要', '紧急'];
const optical = { appearance: 'refraction' } as const;
type Props = { controller: LibraryController };

const immediate = new Set(['theme-toggle', 'switch']);
const projects = new Map([
  ['table', 108],
  ['calendar', 140],
  ['tree-view', 63],
  ['accordion', 33],
  ['ai-prompt', 75],
  ['dialog', 32],
  ['drawer', 32],
  ['popover', 32],
  ['toast', 32],
]);
function Slot({ section, label, choose, children }: {
  section: string;
  label: string;
  choose: LibraryController['selectItem'];
  children: ReactNode;
}) {
  const item = catalogItems.find((i) => i.available?.section === section)!;
  const { ready, ...trigger } = usePreview<HTMLDivElement>(immediate.has(section));
  return (
    <div className="sample-slot" data-control={section} {...trigger}>
      <button type="button" className="bench-link" aria-label={'查看 ' + item.name + ' 详情'}
        onClick={() => choose(item)}>
        {label}<span aria-hidden="true">↗</span>
      </button>
      <div className="sample-surface" aria-busy={!ready || undefined}>
        {ready ? children : (
          <div aria-hidden="true" className="sample-sheet-blank" style={{ height: projects.get(section) ?? 39 }} />
        )}
      </div>
    </div>
  );
}

function Samples({ controller: c }: Props) {
  const [records, setRows] = useState<Row[]>(() =>
    initial.map((row) => ({ ...row, checks: [true, false], archived: false })),
  );
  const [edits, draft] = useState<Record<number, string>>({});
  const [id, pick] = useState(1),
    [scope, setScope] = useState(1),
    [time, setTime] = useState('14:30'),
    [minutes, setMinutes] = useState(24);
  const [priority, setPriority] = useState(1),
    [color, setColor] = useState(1),
    [prompt, setPrompt] = useState('整理本周的评审安排');
  const table = useRef<HTMLDivElement>(null),
    clip = useRef<HTMLSpanElement>(null);
  const [sky, setSky] = useState<'dark' | 'light'>('light');
  const section = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = section.current!,
      win = el.ownerDocument.defaultView!,
      media = win.matchMedia('(prefers-color-scheme:dark)');
    const read = () => setSky(win.getComputedStyle(el).colorScheme === 'dark' ? 'dark' : 'light');
    const observer = new win.MutationObserver(read);
    for (let node: Element | null = el; node; node = node.parentElement)
      observer.observe(node, {
        attributes: true,
        attributeFilter: ['data-ksf-theme', 'data-ksf-view-theme'],
      });
    media.addEventListener('change', read);
    read();
    return () => {
      observer.disconnect();
      media.removeEventListener('change', read);
    };
  }, []);
  const active = records.find((r) => r.id === id)!;
  const project = { ...optical, activeId: id, records: records as [Row, ...Row[]] };
  const shared = { ...optical, records: records as [Row, ...Row[]], value: id, onValueChange: pick };
  function update(patch: Partial<Row>, key = id) {
    setRows((previous) => previous.map((r) => (r.id === key ? { ...r, ...patch } : r)));
  }
  const rowFor = (key: number) =>
    table.current?.querySelector<HTMLElement>('tbody tr[data-key="' + key + '"] button') ?? null;
  function moveClip() {
    const el = clip.current;
    if (!el || el.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const dir = table.current?.querySelector('th[aria-sort=descending]') ? 1 : -1;
    el.getAnimations().forEach((a) => a.cancel());
    const hop = (d: number, offset: number) => ({
      transform: 'translateY(' + -0.82 * d + 'px) rotate(' + dir * 6.2 * d + 'deg)',
      offset,
    });
    el.animate([hop(0, 0), hop(1, 0.21), hop(-0.48, 0.52), hop(0.13, 0.76), hop(0, 1)], {
      duration: 421,
      easing: 'cubic-bezier(.31,.05,.22,1)',
    });
  }
  function cell(section: string, label: string, element: ReactNode) {
    return <Slot section={section} label={label} choose={c.selectItem}>{element}</Slot>;
  }
  return (
    <div className="sample-board" ref={section} style={{ '--sample-tint': colors[color] } as CSSProperties}>
      <div className="instrument-line">
        {cell(
          'theme-toggle',
          '主题切换',
          <ThemeToggle
            appearance="daylight"
            theme={c.theme ?? sky}
            onThemeChange={c.setTheme}
            aria-label="切换本窗口明暗"
          />,
        )}
        {cell('slider', '滑块', <Slider {...optical} />)}
        {cell('switch', '开关', <Switch {...optical} />)}
        {cell('dial', '旋钮调节', <Dial {...optical} />)}
      </div>
      <div className="instrument-grid">
        <div className="instrument-panels">
          <div className="instrument-pad">
            {cell(
              'search-field',
              '搜索框',
              <SearchField
                {...optical}
                records={shared.records}
                onAction={(name) => {
                  const r = records.find((v) => v.name === name);
                  if (r) pick(r.id);
                }}
              />,
            )}
            {cell(
              'color-picker',
              '颜色选择',
              <ColorPicker {...optical} value={color} onValueChange={setColor} />,
            )}
            {cell(
              'time-picker',
              '时间选择',
              <TimePicker {...optical} value={time} onValueChange={setTime} />,
            )}
            {cell('rating', '评分', <Rating {...optical} />)}
            {cell('otp-input', '验证码', <OTPInput {...optical} />)}
            {cell('button', '按钮', <Button {...optical} />)}
            {cell('steps', '步骤条', <Steps {...optical} />)}
            {cell('progress', '进度条', <Progress {...optical} />)}
            {cell('slide-to-confirm', '滑动确认', <SlideToConfirm {...optical} />)}
          </div>
          <div className="instrument-pad">
            {cell('checkbox', '复选框', <Checkbox {...optical} />)}
            {cell(
              'radio-group',
              '单选组',
              <RadioGroup {...optical} value={priority} onValueChange={setPriority} />,
            )}
            {cell('toggle-group', '分段选择', <ToggleGroup {...optical} />)}
            {cell(
              'text-field',
              '输入框',
              <TextField
                {...optical}
                value={edits[id] ?? active.name}
                onValueChange={(name) => draft((prev) => ({ ...prev, [id]: name }))}
              />,
            )}
            {cell('select', '下拉选择', <Select {...optical} value={scope} onValueChange={setScope} />)}
            {cell(
              'number-field',
              '数值输入',
              <NumberField {...optical} value={minutes} onValueChange={setMinutes} />,
            )}
            {cell('tags-input', '标签输入', <TagsInput {...optical} />)}
            {cell('tabs', '标签页', <Tabs {...optical} />)}
            {cell('pagination', '分页', <Pagination {...optical} />)}
          </div>
        </div>
        <div className="record-paper">
          <div
            className="record-table"
            onClick={(event) => {
              if ((event.target as Element).closest('th')) moveClip();
            }}
          >
            <span className="record-clip" ref={clip} aria-hidden="true" />
            {cell('table', '表格', <Table ref={table} {...shared} />)}
          </div>
          <div className="record-fields">
            {cell(
              'calendar',
              '日历',
              <Calendar {...project} value={active.date} onValueChange={(date) => update({ date })} />,
            )}
            <div className="record-tree">
              {cell('tree-view', '树形目录', <TreeView {...shared} />)}
              {cell(
                'accordion',
                '折叠面板',
                <Accordion
                  {...project}
                  value={active.checks}
                  onValueChange={(checks) => update({ checks })}
                />,
              )}
            </div>
          </div>
          {cell(
            'ai-prompt',
            'AI 输入框',
            <AIPrompt
              {...project}
              value={prompt}
              onValueChange={setPrompt}
              time={time}
              referenceSource={rowFor}
            />,
          )}
          <div className="record-commands">
            {cell(
              'dialog',
              '对话框',
              <Dialog
                {...project}
                value={active.name}
                onValueChange={(name) => {
                  update({ name });
                  draft((prev) => ({ ...prev, [id]: name }));
                }}
              />,
            )}
            {cell(
              'drawer',
              '抽屉',
              <Drawer
                {...project}
                time={time}
                minutes={minutes}
                priority={priorities[priority]}
                access={access[scope]}
              />,
            )}
            {cell('popover', '气泡卡片', <Popover {...optical} value={scope} onValueChange={setScope} />)}
            {cell(
              'toast',
              '消息提示',
              <Toast
                {...project}
                value={active.archived}
                onUndoRecord={(key, archived) => update({ archived }, key)}
                onValueChange={(archived) => update({ archived })}
              />,
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
export function ControlBench({ controller }: Props) {
  const [generation, reset] = useState(0);
  return (
    <section className="porcelain-studio" aria-label="基准控件试用">
      <div className="studio-title">
        <h2>
          基准控件 <small>30</small>
        </h2>
        <span>点击名称查看详情　·　数据仅在本窗口模拟</span>
        <Button size="small" icon={<ResetMark key={generation} />} onClick={() => reset((n) => n + 1)}>
          还原控件
        </Button>
      </div>
      <Samples key={generation} controller={controller} />
      <details className="studio-examples">
        <summary>常用组件示例数</summary>
        <QuickTable choose={controller.selectItem} />
      </details>
    </section>
  );
}
