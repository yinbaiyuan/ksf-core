import { ExampleBrowser } from './example-browser';
import { useId, useRef } from 'react';
import type { CatalogItem } from './catalog';
import { componentGroups } from './catalog';
import { hasLiveExample } from './component-live-preview';
import type { ColorTheme } from '@ksf/sdk/theme';
import { componentReferences } from '@ksf/sdk/component-catalog';
import { Breadcrumb } from '@ksf/sdk/breadcrumb';
import { Tabs } from '@ksf/sdk/tabs';
import { Button } from '@ksf/sdk/button';
import { Tag } from '@ksf/sdk/tag';
import { InlineAlert } from '@ksf/sdk/inline-alert';
import { EmptyState } from '@ksf/sdk/empty-state';
import { Heading, Text, InlineCode } from '@ksf/sdk/typography';
import { componentContracts } from './component-contracts';
import { detailTabs, type DetailTab } from './library-model';
export { detailTabs };
export type { DetailTab };
import { CodeView, ApiTable, ContractPanel, ReferencePanel, AgentGuide } from './library-documentation';
import { ViewThemePreview } from './view-page';
import { ThemeColorTable, themeReactUsage } from './theme-page';
export function ComponentDetail({
  item,
  tab,
  onTab,
  exampleId,
  onExample,
  onShowUsage,
  theme,
  expanded,
  onExpand,
  onOverview,
  onGroup,
}: {
  item: CatalogItem;
  tab: DetailTab;
  onTab: (tab: DetailTab) => void;
  exampleId?: string;
  onExample: (id: string) => void;
  onShowUsage: (id: string) => void;
  theme?: ColorTheme;
  expanded: boolean;
  onExpand: (value: boolean) => void;
  onOverview: () => void;
  onGroup: (id: string | null) => void;
}) {
  const id = useId();
  const detail = useRef<HTMLElement>(null);
  function showCode(exampleId: string) {
    onShowUsage(exampleId);
    detail.current?.ownerDocument.getElementById(id + '-usage')?.focus({ preventScroll: true });
  }
  const group = componentGroups.find((value) => value.items.includes(item));
  const contract = componentContracts.find((value) => value.id === item.id);
  const design = contract?.design ?? item.design;
  const example =
    contract?.examples.find((value) => value.id === exampleId) ??
    contract?.examples.find((value) => value.id === contract.showcase?.recommended) ??
    contract?.examples[0];
  const availablePreview = example && hasLiveExample(example.id);
  const isButton = item.id === 'ACT-01';
  const isView = item.id === 'LAY-01';
  const isTheme = item.id === 'FND-01';
  const isTextField = item.id === 'INP-01';
  const apiCaption = isButton
    ? 'ButtonProps · 继承原生 button 属性'
    : isView
      ? 'ViewProps · 继承原生 div 属性并支持 ref'
      : isTheme
        ? '主题颜色 · 公共导出与绑定接口'
        : `${item.name} · 公共接口与原生属性`;
  const playable = !!(item.available && contract && example && availablePreview);
  return (
    <article ref={detail} className="component-detail" data-component-id={item.id}>
      <header className="detail-heading">
        <div className="detail-track">
          <Breadcrumb
            items={[
              { label: '组件总览', onClick: onOverview },
              { label: group?.label ?? '组件', onClick: () => onGroup(group?.id ?? null) },
              { label: item.id },
            ]}
          />
          {item.available ? (
            <div className="detail-entry">
              <InlineCode>{item.available.entry}</InlineCode>
            </div>
          ) : (
            <Tag tone="warning">待实现</Tag>
          )}
        </div>
        <div className="detail-title">
          <Heading level={1}>
            {item.label} <Text tone="muted">{item.name}</Text>
          </Heading>
          <Tabs
            className="detail-tabs"
            label={item.name + ' 详情'}
            items={detailTabs.map((t) => ({
              id: t.id,
              label: t.label,
              tabId: id + '-' + t.id,
              panelId: id + '-panel',
            }))}
            value={tab}
            onValueChange={(v) => onTab(v as DetailTab)}
          />
        </div>
      </header>
      <div
        className="detail-panel"
        role="tabpanel"
        id={id + '-panel'}
        aria-labelledby={id + '-' + tab}
        tabIndex={0}
      >
        {!item.available && (
          <InlineAlert tone="warning" heading="待实现 · 设计讨论稿">
            这里说明用途与候选边界，不表示组件已经交付。
          </InlineAlert>
        )}
        {playable && contract && example && (
          <ExampleBrowser
            contract={contract}
            example={example}
            theme={theme}
            onExample={onExample}
            onShowUsage={showCode}
            tab={tab}
            expanded={expanded}
            onExpand={onExpand}
          >
            {tab === 'usage' && <CodeView key={example.id} source={example.source} />}
          </ExampleBrowser>
        )}
        {tab === 'preview' && design && (
          <section className="component-design-notes" aria-label="设计与验收">
            <Heading level={3}>{playable ? '设计与验收' : '设计预案 · 待实现'}</Heading>
            <dl>
              <dt>材质结构</dt>
              <dd>{design.material}</dd>
              <dt>状态与动作</dt>
              <dd>{design.interaction}</dd>
              <dt>中断与边界</dt>
              <dd>{design.interruption}</dd>
            </dl>
          </section>
        )}
        {tab === 'preview' && !playable && (
          <>
            <EmptyState
              heading="尚无真实 SDK 预览"
              description="组件交付后，这里呈现与用法、API 对应的可操作示例。"
            />
            <section className="detail-notes">
              <Heading level={3}>{isTextField ? '计划核对的场景' : '组件职责'}</Heading>
              {isTextField ? (
                <ol>
                  <li>基础文本输入，保留中文输入法组合过程。</li>
                  <li>外部标签、帮助说明与错误信息关联。</li>
                  <li>受控 / 非受控用法，以及原生表单接入。</li>
                </ol>
              ) : (
                <p>{item.purpose}</p>
              )}
            </section>
            {!contract && item.note && <p>{item.note}</p>}
          </>
        )}
        {tab === 'usage' && (
          <>
            {item.available && example ? (
              <>
                {!playable && <CodeView source={example.source} />}
                {isTheme && (
                  <section>
                    <Heading level={3}>React / CSS 中消费颜色</Heading>
                    <p className="detail-lead">
                      View 自动建立主题边界。下方展示颜色变量在 React 和应用样式中的写法。
                    </p>
                    <CodeView source={themeReactUsage} label="颜色变量用法" />
                  </section>
                )}
                <section className="detail-notes">
                  <Heading level={3}>接入要点</Heading>
                  <ul>
                    {(isButton
                      ? [
                          'type默认button，提交表单显式使用submit。',
                          'loading由应用控制，表达执行状态并防止重复点击；请求与错误处理仍由应用承担。',
                          '导航使用链接，纯图标按钮提供可访问名称。',
                        ]
                      : isView
                        ? [
                            '省略theme时继承最近父View，再跟随宿主。',
                            '间距、尺寸和响应式使用原生style/className。',
                            '支持原生div属性及HTMLDivElement ref。',
                          ]
                        : isTheme
                          ? [
                              '普通DOM引入theme.css，卸载时释放bindTheme订阅。',
                              'themeVars跟随范围，themeColors是固定原始色值。',
                              '局部覆盖只作用于应用自己的容器。',
                            ]
                          : (contract?.prerequisites ?? [])
                    ).map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </section>
              </>
            ) : (
              <>
                <section className="detail-notes">
                  <Heading level={3}>什么时候使用</Heading>
                  <p>
                    {isTextField
                      ? '名称、标题、邮箱等短文本输入；多行内容、日期、数值编辑分别留给对应组件讨论。'
                      : item.purpose}
                  </p>
                </section>
                <section className="detail-notes">
                  <Heading level={3}>如何组合</Heading>
                  <p>
                    {isTextField
                      ? '输入本体与外部 label 组合。帮助、错误和校验由应用处理，未来是否用 Field 统一组合另行确认；placeholder 不替代标签。'
                      : (item.note ?? '由应用组合具体业务，接口在实现前逐项确认。')}
                  </p>
                </section>
                <div className="detail-unavailable-code">
                  <strong>暂无可复制的 {item.name} SDK 示例</strong>
                  <p>当前应用可使用原生 HTML 或自行选择其他组件库。</p>
                </div>
              </>
            )}
            {contract && (
              <details className="agent-guide">
                <summary>Agent 查询与接入命令</summary>
                <AgentGuide contract={contract} exampleId={example?.id} />
              </details>
            )}
          </>
        )}
        {tab === 'api' && (
          <>
            <p className="detail-lead">{contract?.purpose ?? item.purpose}</p>
            {isView && <ViewThemePreview />}
            {contract?.bindings.length ? (
              <section className="detail-notes">
                <Heading level={3}>{item.composition ? '组合依赖' : '公共导出'}</Heading>
                <dl className="detail-exports">
                  {contract.bindings.map((binding) => (
                    <div key={binding.module}>
                      <dt>
                        <code>{binding.module}</code>
                      </dt>
                      <dd>
                        {binding.exports.length
                          ? binding.exports.map((name) => <code key={name}>{name}</code>)
                          : '样式入口，按需引入'}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}
            {item.composition ? (
              <section className="detail-notes">
                <Heading level={3}>组合接入</Heading>
                <p>
                  本条目提供可复制的组合示例，不声明独立业务组件或业务API。上方列出实际依赖，下方记录来源；状态与业务动作在示例应用中组织。
                </p>
                <ul>
                  {contract?.responsibilities.application.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </section>
            ) : contract?.releasedApi ? (
              <>
                <ApiTable rows={contract.releasedApi} name={item.name} caption={apiCaption} />
                {isTheme && <ThemeColorTable />}
                <section className="detail-notes">
                  <Heading level={3}>{isTheme ? '主题范围与生命周期' : '主题与原生行为'}</Heading>
                  <p>
                    {isButton
                      ? '主题从 View / bindTheme 边界继承，Button 没有独立 theme 属性。支持原生 button 属性与真实 HTMLButtonElement ref。'
                      : isView
                        ? 'theme 可选 light / dark；省略时继承最近父 View，再跟随宿主，宿主外回退系统主题。支持原生 div 属性及真实 HTMLDivElement ref，不额外提供 spacing、size 或业务状态接口。'
                        : isTheme
                          ? 'bindTheme(element, sdk, {theme?}) 返回清理函数；局部覆盖只影响本容器，卸载时释放。旧 --ksf-view-* 名称继续兼容。'
                          : item.id === 'FND-02'
                            ? 'Text默认继承文字色，muted使用公共语义色。Heading输出原生标题并提供预设字号与标题间距，p默认底部1em；InlineCode输出原生code。应用可通过CSS调整组合布局。'
                            : item.id === 'FND-03'
                              ? '图标继承currentColor与父级主题；label为空时作为装饰，非空时只暴露一个有名称的图像。ref指向外层span，不绑定图标库。'
                              : item.id === 'FND-04'
                                ? 'Kbd继承文字颜色和公共浅深表面色，输出原生kbd；符号名称使用aria-label。不会注册或拦截任何按键。'
                                : contract.prerequisites.join(' ')}
                  </p>
                  {contract.unsupported?.filter(
                    (value) => !componentReferences.components[item.id]?.notCovered.includes(value),
                  ).length ? (
                    <ul>
                      {contract.unsupported
                        .filter(
                          (value) => !componentReferences.components[item.id]?.notCovered.includes(value),
                        )
                        .map((value) => (
                          <li key={value}>{value}</li>
                        ))}
                    </ul>
                  ) : null}
                </section>
              </>
            ) : (
              <>
                <section className="detail-notes">
                  <Heading level={3}>正式接口</Heading>
                  <p>正式导入：无。正式 API：无。下面的候选规格仍待讨论。</p>
                </section>
                {contract?.proposedApi ? (
                  <ApiTable rows={contract.proposedApi} name={item.name} proposed />
                ) : (
                  <p>{item.note ?? '后续根据实际场景细化。'}</p>
                )}
              </>
            )}
            <ReferencePanel id={item.id} />
            {contract && (
              <>
                <section className="detail-notes">
                  <Heading level={3}>兼容与可用性</Heading>
                  <p>
                    当前资料来自 SDK {contract.sdkEvidence.observedVersion}。最早支持版本尚未核定，Agent
                    必须检查目标工程的实际公共导出。
                    {contract.delivery === 'planned'
                      ? '本条目不可用于生成 SDK 导入代码。'
                      : isTheme
                        ? '配色与绑定代码随应用打包，可供 React、普通 DOM 或其他组件库使用。'
                        : '应用仍自行打包所选组件与 React，不依赖统一 renderer。'}
                  </p>
                </section>
                <ContractPanel contract={contract} />
              </>
            )}
          </>
        )}
      </div>
    </article>
  );
}
