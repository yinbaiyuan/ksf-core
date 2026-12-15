import React, { useLayoutEffect, useRef, useState } from 'react';
import { WindowToolbar, StackedTool } from '@ksf/sdk/window-toolbar';
import { MotionIcon } from '@ksf/sdk/motion-icon';
import { ToggleGroup } from '@ksf/sdk/toggle-group';
import { IconButton } from '@ksf/sdk/icon-button';
import { Popover } from '@ksf/sdk/popover';
import { Button } from '@ksf/sdk/button';
import { DropdownMenu } from '@ksf/sdk/dropdown-menu';
import { toolbarLayout } from './toolbarLayout.js';
import './toolbar.css';

const BackIcon = () => <MotionIcon name="back" size={16} />;
const ForwardIcon = () => <MotionIcon name="forward" size={16} />;

const views = [
  { value: 'graph', label: '平面' },
  { value: 'space', label: '3D' },
  { value: 'list', label: '列表' },
];
const art = (item) => <MotionIcon size={18} name={item.art} />;
export function AbilityToolbar({
  filtersOpen,
  filterPanelId,
  filterName,
  filterCount,
  toggleFilters,
  view,
  onView,
  actions,
  back,
  forward,
  disabled,
  theme,
  children,
}) {
  const filterLabel = filtersOpen ? '收起筛选侧栏' : '展开筛选侧栏';
  const row = useRef(null),
    arrows = useRef(null),
    controls = useRef(null),
    more = useRef(null);
  const [budget, resize] = useState(0);
  useLayoutEffect(() => {
    const el = row.current;
    const measure = () => {
      const active = el.ownerDocument.activeElement;
      const tool = active?.closest('[data-ksf-object-tool]');
      // Move keyboard focus to More if the focused command will be hidden.
      if (tool && el.contains(tool) && el.clientWidth < el.scrollWidth)
        more.current?.focus({ preventScroll: true });
      // Two 6px gaps and 3px padding at both ends.
      resize(el.clientWidth - arrows.current.offsetWidth - controls.current.offsetWidth - 18);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(arrows.current);
    observer.observe(controls.current);
    measure();
    return () => observer.disconnect();
  }, []);
  const { groups, menu, compact } = toolbarLayout(actions, budget);
  const items = menu.map((a) => ({
    id: a.id,
    label: a.label,
    icon: art(a),
    disabled: a.disabled || a.busy,
    checked: a.pressed,
    extra: a.pressed ? <span aria-hidden="true">✓</span> : undefined,
    onAction: a.onAction,
  }));
  return (
    <WindowToolbar
      label="能力工具栏"
      layout="stacked"
      actions={[]}
      navigation={
        <div className="ab-toolbar" ref={row} data-ksf-theme={theme} data-compact={compact}>
          <div ref={arrows} className="ab-history" role="group" aria-label="浏览历史与筛选">
            <Button
              className="ab-nav-key ab-filter-key"
              shape="circle"
              icon={<MotionIcon name="directory" size={16} />}
              aria-label={filterLabel}
              aria-expanded={filtersOpen}
              aria-controls={filtersOpen ? filterPanelId : undefined}
              disabled={disabled}
              title={filterLabel + (filterName ? ' · ' + filterName + ' · ' + filterCount + ' 项' : '')}
              onClick={toggleFilters}
            />
            <IconButton
              icon={BackIcon}
              label="返回"
              variant="text"
              shape="circle"
              disabled={disabled || !back}
              onClick={back || undefined}
            />
            <IconButton
              icon={ForwardIcon}
              label="前进"
              variant="text"
              shape="circle"
              disabled={disabled || !forward}
              onClick={forward || undefined}
            />
          </div>
          <div className="ab-primary-tools">
            {groups.map((group) => (
              <div
                key={group[0].id}
                className="ab-tool-group"
                role="group"
                aria-label={group[0].id === 'refresh' ? '目录操作' : '图谱显示'}
              >
                {group.map((a) => (
                  <StackedTool
                    key={a.id}
                    label={a.label}
                    data-window-action={a.id}
                    aria-pressed={a.pressed}
                    aria-busy={a.busy || undefined}
                    disabled={a.disabled || a.busy}
                    artwork={art(a)}
                    onClick={a.onAction}
                  />
                ))}
              </div>
            ))}
          </div>
          {items.length > 0 && (
            <DropdownMenu
              ref={more}
              label="更多应用操作"
              placement="bottom-end"
              triggerMode="click"
              disabled={disabled}
              triggerProps={{ className: 'ab-nav-key', shape: 'circle', title: '更多应用操作' }}
              trigger={<MotionIcon name="more" size={16} />}
              items={items}
            />
          )}
          <div className="ab-controls" ref={controls}>
            <ToggleGroup
              label="浏览视图"
              shape="round"
              size="medium"
              options={views}
              value={view}
              onValueChange={onView}
              disabled={disabled}
            />
            {children}
            <Popover
              className="ab-help"
              trigger="click"
              placement="bottom-end"
              label="浏览帮助"
              heading="浏览能力"
              content={
                <div className="ab-help-copy">
                  <p>平面和 3D 展示引用关系，箭头指向被引用的能力。单击节点查看定义，聚焦时双击图标或名称即可切换中心。</p>
                  <p>
                    点返回箭头左侧的边栏按钮展开或收起筛选。来源选一项，类型可多选。展开「能力源」可指定具体来源。
                  </p>
                  <p>选中后可调关联深度。「引用」沿箭头查它用到了谁，「被引用」逆着箭头查谁用到了它。「全部」每一层都查两个方向。</p>
                  <p>用返回和前进逐步恢复浏览记录。点图谱左上角的「返回全图」退出聚焦，保留当前筛选。</p>
                </div>
              }
            >
              <Button
                className="ab-nav-key"
                shape="circle"
                icon={<MotionIcon name="help" size={17} />}
                aria-label="浏览帮助"
                disabled={disabled}
              />
            </Popover>
          </div>
        </div>
      }
    />
  );
}
