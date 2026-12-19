import { useEffect, useState } from 'react';
import type { AIImage, AITask } from './ai-tasks';
import { TaskButton, type TaskAction } from './ai-task-action';
import './ai-task-ui.css';
export interface AIResultPreviewProps {
  task: AITask;
  adopted?: boolean;
  onAdopt?: TaskAction;
  loadImage?: (id: string, signal: AbortSignal) => Promise<Uint8Array>;
  imageAlt?: string;
}
function SavedImage({ task, loadImage, imageAlt }: AIResultPreviewProps) {
  const image = task.output!.value as AIImage;
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const id = task.aiTaskId;
  useEffect(() => {
    if (!loadImage) return;
    const controller = new AbortController();
    let local = '';
    setFailed(false);
    setUrl('');
    void Promise.resolve()
      .then(() => loadImage(id, controller.signal))
      .then((bytes) => {
        if (controller.signal.aborted) return;
        local = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
        setUrl(local);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      if (local) URL.revokeObjectURL(local);
    };
  }, [id, loadImage, retry]);
  return (
    <>
      {loadImage &&
        (failed ? (
          <div role="alert">
            图片读取失败 <TaskButton action={() => setRetry((x) => x + 1)} label="重新读取" />
          </div>
        ) : url ? (
          <img
            className="ksf-ai-image"
            src={url}
            alt={imageAlt ?? '生成的图片'}
            onError={() => setFailed(true)}
          />
        ) : (
          <span role="status">正在读取图片…</span>
        ))}
      <div className="ksf-ai-line">
        <span className="ksf-ai-sub">
          PNG · {image.width} × {image.height} · {Math.ceil(image.size / 1024)} KiB
        </span>
        {url && !failed && (
          <a href={url} download={id + '.png'}>
            下载原图
          </a>
        )}
      </div>
    </>
  );
}

export function AIResultPreview({ task, adopted, onAdopt, loadImage, imageAlt }: AIResultPreviewProps) {
  if (task.status !== 'succeeded' || !task.output) return <span className="ksf-ai-sub">暂无已保存结果</span>;
  return (
    <section key={task.aiTaskId} aria-label="生成结果" className="ksf-ai-block ksf-ai-result">
      <div className="ksf-ai-line" role="status">
        <strong>{adopted ? '应用已采用' : '结果已保存'}</strong>
        {task.delivery && (
          <span className="ksf-ai-sub">{task.delivery.status === 'delivered' ? '已收稿' : '待收稿'}</span>
        )}
      </div>
      {task.output.format === 'image' ? (
        <SavedImage task={task} loadImage={loadImage} imageAlt={imageAlt} />
      ) : (
        <div className="ksf-ai-body" aria-label="结果正文" tabIndex={0}>
          {task.output.format === 'text'
            ? String(task.output.value)
            : JSON.stringify(task.output.value, null, 2)}
        </div>
      )}
      {!adopted && onAdopt && <TaskButton primary action={onAdopt} label="采用此版" />}
    </section>
  );
}
