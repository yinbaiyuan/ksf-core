import React, { useState, useEffect } from 'react';
import { NavigationList } from '@ksf/sdk/navigation-list';
import { Checkbox } from '@ksf/sdk/checkbox';
import { Button } from '@ksf/sdk/button';
import { Drawer } from '@ksf/sdk/drawer';
import { LayoutGrid, Cpu, UserRound, FolderOpen, FolderClosed } from 'lucide-react';
import { typeIcons } from './AbilityArt.jsx';
import { types } from './model.js';
import './filters.css';

const sections = {
  all: ['全部来源', LayoutGrid],
  system: ['系统内置', Cpu],
  user: ['个人能力', UserRound],
  external: ['能力源', FolderClosed],
};

function SourceRow({ name, count }) {
  return (
    <span className="ab-choice-copy">
      <span title={name}>{name}</span>
      <small>{count}</small>
    </span>
  );
}
export function DirectoryFilters({
  id,
  origin,
  sources,
  filter,
  ranked,
  count,
  busy,
  partial,
  hasQuery,
  onChange,
  reset,
  pinned,
  drawer,
  onClose,
  theme,
}) {
  const [expanded, setExpanded] = useState(['external']);
  const specific = origin.startsWith('source:');
  useEffect(() => {
    if (specific) setExpanded(['external']);
  }, [origin, specific]);
  const changed = origin !== 'all' || filter.length > 0 || hasQuery;
  const visibleCount = (number) => (busy ? '…' : number);
  const open = expanded.includes('external');
  const item = ({ value, name, count }) => {
    const [text, symbol] = sections[value] ?? [name.replace(/能力源$/, '') || name];
    const Glyph = value === 'external' && open ? FolderOpen : symbol;
    return {
      id: value,
      icon: Glyph ? <Glyph size={16} strokeWidth={1.9} aria-hidden="true" /> : undefined,
      label: <SourceRow name={text} count={visibleCount(count)} />,
    };
  };
  const entries = Object.keys(sections).map((key) => item(sources.find((s) => s.value === key)));
  const branch = entries.find((e) => e.id === 'external');
  branch.children = sources.filter((s) => s.value.startsWith('source:')).map(item);
  const foldedSource = specific && !open;
  if (foldedSource) {
    // Keep the selected source and its count readable even when the tree is folded.
    const current = branch.children.find((child) => child.id === origin);
    if (current) branch.label = current.label;
  }
  const summary = busy ? '正在读取…' : (partial ? '已加载 ' : changed ? '匹配 ' : '共 ') + count + ' 项';
  const resetButton = (
    <Button variant="text" size="small" disabled={!changed} onClick={reset} title="清除筛选和搜索">
      重置
    </Button>
  );
  const content = (
    <div id={id} className="ab-filters" data-ksf-theme={theme}>
      {pinned && !drawer && (
        <div className="ab-filter-heading">
          <strong>能力筛选</strong>
          {resetButton}
        </div>
      )}
      <div className="ab-filter-scroll">
        <div className="ab-filter-title">能力来源</div>
        <NavigationList
          label="能力来源"
          className="ab-origins"
          items={entries}
          selectedId={foldedSource ? 'external' : origin}
          expandedIds={expanded}
          onExpandedChange={setExpanded}
          selectBranches
          onSelect={(value) => {
            if (foldedSource && value === 'external') setExpanded(['external']);
            else if (value !== origin) onChange({ origin: value });
          }}
        />
        <div className="ab-filter-divider" />
        <div className="ab-filter-title">
          能力类型<span>可多选</span>
        </div>
        <div role="group" aria-label="能力类型，可多选" className="ab-filter-kinds">
          {Object.entries(types).map(([key, title]) => {
            const TypeIcon = typeIcons[key];
            return (
              <Checkbox
                key={key}
                checked={filter.includes(key)}
                aria-label={title}
                onCheckedChange={(on) =>
                  onChange({ filter: on ? [...filter, key] : filter.filter((t) => t !== key) })
                }
              >
                <span className="ab-choice-copy" data-kind={key}>
                  <TypeIcon size={16} strokeWidth={1.9} aria-hidden="true" />
                  <span>{title}</span>
                </span>
                <small>{visibleCount(ranked.filter((n) => n.type === key).length)}</small>
              </Checkbox>
            );
          })}
        </div>
      </div>
      <div className="ab-filter-total" role="status">
        {summary}
        {(!pinned || drawer) && (
          <>
            {resetButton}
            <Button size="small" onClick={onClose}>
              完成
            </Button>
          </>
        )}
      </div>
    </div>
  );
  if (!pinned || drawer)
    return (
      <Drawer
        className="ab-filter-drawer"
        open={drawer}
        side="start"
        size={258}
        title="能力筛选"
        onClose={onClose}
      >
        {content}
      </Drawer>
    );
  return (
    <aside className="ab-filter-rail" aria-label="能力筛选">
      {content}
    </aside>
  );
}
