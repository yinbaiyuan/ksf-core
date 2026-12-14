import React, {useLayoutEffect, useRef, useState} from 'react';
import {useApplicationSDK} from '@ksf/sdk/react';
import {bindTheme} from '@ksf/sdk/theme';
import {Button} from '@ksf/sdk/button';
import {SearchField} from '@ksf/sdk/search-field';
import {Kbd} from '@ksf/sdk/kbd';
import {DropdownMenu} from '@ksf/sdk/dropdown-menu';

export function navigationWidth(width: number) {
  return width >= 1190 ? 204 : width >= 960 ? 166 : width >= 640 ? 76 : 64;
}

/** The date comes from the attention projection, in the user's configured time zone. */
export function JournalDate({date}: {date?: string}) {
  if (!date) return null;
  const [year, month, day] = date.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return <time className="journal-date" dateTime={date} aria-label={'今天 ' + date}>
    <b>{day}</b><span>星期{'日一二三四五六'[weekday]}<small>{year}年{month}月</small></span>
  </time>;
}

// Small controls use ink silhouettes. Keep straight navigation arrows distinct
// from the paper turns that undo/redo a change to a task.
function panelMark(left: boolean) {
  return <>
    <rect x="1.5" y="2.5" width="17" height="15" rx="2.5"/>
    <rect x={left ? 2 : 12} y="3" width="6" height="14" rx="1" stroke="none" fill="currentColor" fillOpacity=".56"/>
    <path d={left ? 'M8 3v14M11 7h4M11 11h3' : 'M12 3v14M5 7h4M5 11h3'}/>
  </>;
}
const toolbarMarks = {
  directory: panelMark(true),
  inspector: panelMark(false),
  back: <path d="M17.5 10h-15M9 3.5 2.5 10 9 16.5"/>,
  forward: <path d="M2.5 10h15M11 3.5l6.5 6.5-6.5 6.5"/>,
  more: <g stroke="none" fill="currentColor">
    {[3,10,17].map(x=><circle key={x} cx={x} cy="10" r="1.9"/>)}
  </g>,
  search: <>
    <circle cx="8.3" cy="8.3" r="6.4" fill="currentColor" fillOpacity=".07" strokeWidth="2.1"/>
    <path d="m5.4 8.2 1.9 1.9 3.7-4" strokeWidth="1.65"/>
    <path d="m13 13 4.7 4.7" strokeWidth="3"/>
  </>
};
type Mark = keyof typeof toolbarMarks;
function ToolbarMark({name}: {name: Mark}) {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20"
    fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {toolbarMarks[name]}
  </svg>;
}

function isMark(id: string): id is Mark {
  return Object.hasOwn(toolbarMarks, id);
}

interface Tool {
  id: Mark | 'create' | 'capture' | 'refresh' | 'undo' | 'redo';
  name: string;
  run: () => void;
  hint?: string;
  pressed?: boolean;
  disabled?: boolean;
  busy?: boolean;
}
interface Props {
  ready: boolean;
  directory?: boolean;
  inspector: boolean;
  settings: boolean;
  toggleDirectory: () => void;
  toggleInspector: () => void;
  back?: () => void;
  forward?: () => void;
  create?: () => void;
  collect: () => void;
  reload: () => void;
  loading: boolean;
  undo?: () => void;
  redo?: () => void;
  historyBusy: boolean;
  historyHint: (direction: 'undo' | 'redo') => string;
  searchRef: React.RefObject<HTMLInputElement | null>;
  search?: string;
  onSearch: (text: string) => void;
  shortcut: string;
}

/** Measure the space assigned by WindowToolbar, excluding the host window controls. */
export function TimeToolbar(props: Props) {
  const root = useRef<HTMLDivElement>(null);
  const sdk = useApplicationSDK();
  // The toolbar lives in a portal outside the app's View theme boundary.
  useLayoutEffect(()=>root.current ? bindTheme(root.current,sdk) : undefined,[sdk]);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const measure = () => setWidth(node.clientWidth);
    const resize = new ResizeObserver(measure);
    resize.observe(node);
    measure();
    return () => resize.disconnect();
  }, []);
  const {search, searchRef, onSearch, historyHint} = props;
  const nav: Tool[] = [];
  const tools: Tool[] = [];
  const right: Tool[] = [];
  const extra: Tool[] = [];
  const place = (group: Tool[], min: number, tool: Tool) =>
    (width >= min ? group : extra).push(tool);
  if (props.directory !== undefined) {
    place(nav, 330, {id: 'directory', name: '边栏', run: props.toggleDirectory, pressed: props.directory});
  }
  place(nav, 633, {id:'back', name:'后退', disabled:!props.back, run:()=>props.back?.()});
  place(nav, 633, {id:'forward', name:'前进', disabled:!props.forward, run:()=>props.forward?.()});
  place(tools, 247, {id:'create', name:'新建任务', disabled:!props.create, run:()=>props.create?.()});
  place(tools, 179, {id:'capture', name:'快速收集', run:props.collect});
  place(tools, 412, {id:'refresh', name:'刷新', disabled:props.loading, busy:props.loading, run:props.reload});
  for (const id of ['undo','redo'] as const) {
    place(tools, 535, {id, name:id==='undo'?'撤销':'重做', hint:historyHint(id),
      disabled:!props[id], busy:props.historyBusy, run:()=>props[id]?.()});
  }
  place(right, 300, {id:'inspector', name:'检查器', disabled:props.settings,
    pressed:props.inspector && !props.settings, run:props.toggleInspector});

  function clear() {
    onSearch('');
    searchRef.current?.focus();
  }
  function control(item: Tool) {
    if(isMark(item.id))return <Button key={item.id} shape="circle" className="desk-key"
      variant={item.pressed?'solid':'outlined'} tone={item.pressed?'primary':'neutral'}
      aria-label={item.name} title={item.name} data-tool={item.name} data-art={item.id}
      aria-pressed={item.pressed} disabled={!props.ready||item.disabled} onClick={item.run}
      icon={<ToolbarMark name={item.id}/>}/>;
    return <button type="button" key={item.id} aria-label={item.name} title={item.hint || item.name}
      className="desk-object" data-tool={item.name} data-art={item.id} aria-description={item.hint}
      aria-pressed={item.pressed} aria-busy={item.busy || undefined}
      disabled={!props.ready || item.disabled} onClick={item.run}>
      <i aria-hidden="true"/><span>{item.name}</span>
    </button>;
  }
  return <div ref={root} className="of-toolbar" data-ksf-toolbar-layout="stacked" role="group" aria-label="时间管理工具">
    {!!nav.length && <div className="desk-nav">{nav.map(control)}</div>}
    {!!tools.length && <div className="desk-primary">{tools.map(control)}</div>}
    <div className="desk-right">
      {search !== undefined && <div className="of-search" role="search">
        <SearchField ref={searchRef} aria-label="搜索此处" placeholder="搜索此处" autoComplete="off"
          searchPosition="start" searchLabel="聚焦搜索" searchAction={<i className="desk-lens"><ToolbarMark name="search"/></i>}
          onSearch={()=>searchRef.current?.focus()} value={search} onValueChange={onSearch}
          onKeyDown={e=>{if(e.key==='Escape'&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229){e.preventDefault();clear();}}}
          clearable suffix={!search&&width>940?<Kbd>{props.shortcut}K</Kbd>:undefined}/>
      </div>}
      {right.map(control)}
      {!!extra.length && <DropdownMenu label="更多操作" className="desk-more" triggerMode="click"
        placement="bottom-end" trigger={<ToolbarMark name="more"/>} triggerProps={{className:'desk-key',shape:'circle'}}
        items={extra.map(item=>({
          id:item.id, label:item.name, disabled:!props.ready || item.disabled, onAction:item.run,
          ...(item.pressed !== undefined ? {checked:item.pressed}:{}),
          icon:isMark(item.id) ? <ToolbarMark name={item.id}/> : <i className="desk-menu-object" data-art={item.id}/>
        }))}/>}
    </div>
  </div>;
}
