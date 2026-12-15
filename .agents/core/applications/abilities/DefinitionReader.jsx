import React, { useMemo, useState } from 'react';
import { Dialog } from '@ksf/sdk/dialog';
import { ToggleGroup } from '@ksf/sdk/toggle-group';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

const tabs = [
  { value: 'body', label: '完整定义' },
  { value: 'metadata', label: '元数据' },
  { value: 'source', label: '原文' },
];

// Definitions may come from external sources. The reader is intentionally
// inert: no embedded controls, scripts, remote images or live navigation.
function markdown(body) {
  try {
    return DOMPurify.sanitize(marked.parse(body, { async: false, gfm: true }), {
      ALLOWED_TAGS: ['p','br','hr','strong','em','del','blockquote','ul','ol','li','h1','h2','h3','h4',
        'h5','h6','pre','code','table','thead','tbody','tr','th','td','sup','sub','kbd'],
      ALLOWED_ATTR: ['start','colspan','rowspan'],
      ALLOW_DATA_ATTR: false,
      ALLOW_ARIA_ATTR: false,
    });
  } catch {
    return null;
  }
}

export function DefinitionReader({ object, initial, close }) {
  const [tab, setTab] = useState(initial);
  const body = object.body || '';
  const html = useMemo(() => tab === 'body' ? markdown(body) : null, [body, tab]);
  return (
    <Dialog open centered width={860} title={object.metadata.name} footer={false} onClose={close}
      className="ab-reader" description={object.id + '@' + object.version}>
      <ToggleGroup label="查看内容" shape="round" size="small" options={tabs} value={tab} onValueChange={setTab} />
      <section className="ab-reader-page" key={tab} tabIndex={0} aria-label={tabs.find(t => t.value === tab).label}>
        {tab === 'metadata' ? <pre>{JSON.stringify(object.metadata, null, 2)}</pre>
          : tab === 'source' || !html ? <pre>{body || '暂无定义正文'}</pre>
          : <article dangerouslySetInnerHTML={{ __html: html }} />}
      </section>
    </Dialog>
  );
}
