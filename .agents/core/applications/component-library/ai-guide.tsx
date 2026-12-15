import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Copy } from 'lucide-react';
import { Button } from '@ksf/sdk/button';
import { SearchField } from '@ksf/sdk/search-field';
import { Select } from '@ksf/sdk/select';
import {
  componentContracts, componentGroups, componentRecord, searchComponentRecords,
  type CatalogItem, type ComponentExample,
} from '@ksf/sdk/component-catalog';
import { guideChapters, guideSection } from '@ksf/sdk/component-guide';
import standard from '@ksf/sdk/design-standard?raw';
import { PorcelainReference, referencePath } from './porcelain-reference';

const chapters = guideChapters(standard);
const chapterOptions = chapters.map(({ name, selector }, i) => ({ label: (i + 1) + ' · ' + name, value: selector }));
const groupOptions = componentGroups.map(({ id, label }) => ({ label, value: 'group:' + id }));

export default function AiGuide({ selectedId, onOpen }: { selectedId?: string; onOpen: (item: CatalogItem) => void }) {
  const [section, setSection] = useState('');
  const [query, setQuery] = useState(selectedId ?? '');
  const [exampleId, setExampleId] = useState('');
  const entry = componentRecord(query);
  const searching = !!query.trim() && !entry;
  const matches = searching ? searchComponentRecords(query, { includePlanned: true, limit: 8 }) : [];
  const chapter = chapters.find(c => c.selector === section);
  const group = componentGroups.find(g => 'group:' + g.id === section);
  const examples = componentContracts.find(c => c.id === entry?.id)?.examples ?? [];
  const example = examples.find(e => e.id === exampleId);
  const selector = entry?.id ?? section;

  function choose(next: string, text = '') {
    setSection(next);
    setQuery(text);
    setExampleId('');
  }

  return (
    <div className="manual-source">
      <p>先复制入口给 AI。需要补充细节时，选一章、一个分类或一个组件，示例源码可逐例复制。</p>
      <div className="guide-tools">
        <Button onClick={() => choose('')}>读取入口</Button>
        <Select aria-label="规范章节" placeholder="规范章节" value={chapter?.selector ?? ''}
          options={chapterOptions} onValueChange={value => choose(value)} />
        <Select aria-label="组件分类" placeholder="组件分类" value={group ? section : ''}
          options={groupOptions} onValueChange={value => choose(value)} />
        <SearchField aria-label="搜索组件" placeholder="编号或名称，如 ACT-01" searchPosition="start"
          value={query} clearable onValueChange={value => choose('', value)} />
      </div>
      {group && (
        <div className="guide-picker">
          <Select aria-label="分类内组件" value={entry?.id ?? 'index'} onValueChange={id => choose(section, id === 'index' ? '' : id)}
            options={[{ label: '分类索引', value: 'index' }, ...group.items.map(item => ({
              value: item.id, label: item.id + ' · ' + item.label + (item.delivery === 'planned' ? '（待实现）' : ''),
            }))]} />
        </div>
      )}
      {searching ? (
        <>
          <p role="status">{matches.length ? '请选择要读取的组件' : '没有匹配项，请换个关键词或清空搜索。'}</p>
          <div className="guide-matches">
            {matches.map(item => <Button key={item.id} onClick={() => choose('', item.id)}>
              {item.id} · {item.label}{item.delivery === 'planned' ? '（待实现）' : ''}
            </Button>)}
          </div>
        </>
      ) : (
        <>
          {entry && <div className="guide-picker">
            {examples.length > 0 && <Select aria-label="示例源码" value={exampleId || 'index'} onValueChange={setExampleId}
              options={[{ value: 'index', label: '组件说明与示例索引' },
                ...examples.map(ex => ({ value: ex.id, label: ex.title + ' · ' + ex.id }))]} />}
            <Button variant="text" icon={<ArrowUpRight />} onClick={() => onOpen(entry)}>打开组件详情</Button>
          </div>}
          <GuideText key={example?.id ?? selector} selector={selector} example={example}
            title={entry ? entry.id + ' · ' + entry.label : chapter?.name ?? group?.label ?? '读取入口'} />
        </>
      )}
    </div>
  );
}

// A change of section remounts this preview so a late import or clipboard reply cannot affect the next selection.
function GuideText({ selector, title, example }: { selector: string; title: string; example?: ComponentExample }) {
  const [code, setCode] = useState('');
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [feedback, notify] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!example) return;
    let current = true;
    void import('./component-contracts').then(({ documentationContract }) => {
      if (!current) return;
      const source = documentationContract(selector).examples.find(e => e.id === example.id)?.source;
      if (!source) throw Error('Missing example');
      setCode([
        '## ' + title + ' · ' + example.title + ' · ' + example.id, '', example.effects, '',
        '仅供参考。接入前用 `ksf-app components example ' + example.id +
          ' --app-dir "应用目录" --json` 核对目标支持。', '', '~~~~tsx', source, '~~~~',
      ].join('\n'));
    }).catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [example, selector, title, attempt]);

  const content = example ? code : guideSection(standard, componentGroups, componentContracts, selector) ?? '';
  async function copy() {
    try {
      await navigator.clipboard.writeText(content);
      notify('已复制');
    } catch {
      field.current?.focus();
      field.current?.select();
      notify('已选中，请按 ⌘ / Ctrl + C 复制');
    }
  }
  return (
    <>
      <div className="manual-readout">
        <b>{title}{example && ' · ' + example.title}</b>
        <span role="status">{content ? [content.length.toLocaleString('zh-CN') + ' 字符', feedback].filter(Boolean).join(' · ')
          : failed ? '示例读取失败' : '正在读取示例…'}</span>
        {failed && <Button onClick={() => { setFailed(false); retry(n => n + 1); }}>重试</Button>}
        <Button icon={feedback === '已复制' ? <Check /> : <Copy />} disabled={!content}
          variant="solid" tone="primary" onClick={copy}>
          {example ? '复制示例' : selector ? '复制当前段' : '复制入口'}
        </Button>
      </div>
      {!example && content.includes('(' + referencePath + ')') && <PorcelainReference />}
      <textarea ref={field} aria-label="AI 可读取的 Markdown 原文" readOnly value={content} spellCheck={false} />
    </>
  );
}
