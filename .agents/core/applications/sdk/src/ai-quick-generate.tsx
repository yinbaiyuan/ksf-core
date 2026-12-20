import { useEffect, useRef, useState } from 'react';
import { createAIClient } from './ai-tasks';
import { observeAITask, type AITaskView } from './ai-observe';
import { taskState } from './ai-task-ui';
import { Button } from './button';
import type { QuickTransport } from './ai-quick-action';
import './ai-quick-generate.css';

type Ticket = { key: string; version: string };
export interface AIQuickGenerateProps {
  scope: string;
  version: string;
  label: string;
  transport: QuickTransport;
  adoptLabel?: string;
  adoptedKey?: string;
  onAdopt?: (candidate: Ticket & { text: string }) => Promise<void>;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
}

export function AIQuickGenerate(props: AIQuickGenerateProps) {
  return <QuickSession key={props.scope} {...props} />;
}

function QuickSession({
  scope,
  version,
  label,
  adoptLabel = '采用结果',
  transport,
  onAdopt,
  adoptedKey,
  storage,
}: AIQuickGenerateProps) {
  const slot = 'ksf.quick.v1:' + scope;
  const session = useRef<AbortController | null>(null);
  const ticket = useRef<Ticket | null>(null);
  const busy = useRef(false);
  const [view, setView] = useState<AITaskView>();
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<
    'loading' | 'idle' | 'starting' | 'watching' | 'reading' | 'ready' | 'missing' | 'error'
  >('loading');
  const [issue, setIssue] = useState('');
  const [action, setAction] = useState('');
  const [saved, setSaved] = useState('');
  const [copy, setCopy] = useState('');
  const task = view?.task;
  const state = taskState(task);
  const stale = !!ticket.current && ticket.current.version !== version;
  const adopted =
    phase === 'ready' &&
    !!ticket.current &&
    (adoptedKey === ticket.current.key || saved === ticket.current.key);
  const pending = phase === 'starting' || phase === 'loading' || phase === 'reading';
  const checking = phase === 'error' || state.unknown || state.pending;
  const running = phase === 'watching' && state.active;
  const fail = (e: unknown) => (e instanceof Error ? e.message : '操作失败，请核对原任务');

  async function connect(op: 'start' | 'lookup' | 'cancel', current: Ticket) {
    session.current?.abort();
    const controller = new AbortController();
    session.current = controller;
    const signal = controller.signal;
    ticket.current = current;
    setPhase(op === 'start' ? 'starting' : 'loading');
    setIssue('');
    setText('');
    setView(undefined);
    setCopy('');
    try {
      if (op === 'start') {
        try {
          (storage ?? localStorage).setItem(slot, JSON.stringify(current));
        } catch {
          ticket.current = null;
          throw Error('无法保存恢复记录，未提交任务。请启用本地存储后重新打开。');
        }
      }
      if (op === 'cancel') await transport({ ...current, op });
      if (signal.aborted) return;
      const id = await transport({ ...current, op: op === 'start' ? 'start' : 'lookup' });
      if (signal.aborted) return;
      if (id === null && op !== 'start') {
        setPhase('missing');
        return;
      }
      if (typeof id !== 'string' || !id) throw Error('未取得任务回执');
      // Only the two read methods used by the SDK observer cross this bridge.
      const client = createAIClient({
        services: {
          call<T>(_service: string, method: string, args: unknown[] = []) {
            if (method !== 'events' && method !== 'get') throw Error('不支持的读取操作');
            return transport({ ...current, op: method, after: Number(args[1] ?? 0) }) as Promise<T>;
          },
        },
      });
      let reading = false;
      await observeAITask(
        client,
        id,
        (next) => {
          if (signal.aborted || reading) return;
          setView(next);
          if (next.task.status !== 'succeeded' || taskState(next.task).blocked) {
            setPhase('watching');
            return;
          }
          reading = true;
          setPhase('reading');
          void transport({ ...current, op: 'result' })
            .then((value) => {
              if (signal.aborted) return;
              if (typeof value !== 'string' || !value.trim()) throw Error('结果为空');
              setText(value);
              setPhase('ready');
            })
            .catch((e) => {
              if (!signal.aborted) {
                setIssue(fail(e));
                setPhase('error');
              }
            });
        },
        signal,
      );
    } catch (e) {
      if (!signal.aborted) {
        setIssue(fail(e));
        setPhase('error');
      }
    }
  }

  useEffect(() => {
    try {
      const raw = (storage ?? localStorage).getItem(slot);
      if (raw) {
        const last = JSON.parse(raw);
        if (typeof last?.key !== 'string' || typeof last.version !== 'string')
          throw Error('任务记录不可读');
        void connect('lookup', { key: last.key, version: last.version });
      } else setPhase('idle');
    } catch (e) {
      setIssue(fail(e));
      setPhase('error');
    }
    return () => session.current?.abort();
  }, [slot]);

  function start(reuse = false) {
    if (busy.current || pending || state.blocked) return;
    if (!scope.trim() || !version.trim()) {
      setIssue('请提供任务范围和材料版本');
      return;
    }
    busy.current = true;
    try {
      const current = reuse && ticket.current ? ticket.current : { key: crypto.randomUUID(), version };
      void connect('start', current);
    } finally {
      queueMicrotask(() => {
        busy.current = false;
      });
    }
  }
  async function adopt() {
    if (!ticket.current || !onAdopt || stale || adopted || busy.current || !text) return;
    busy.current = true;
    setAction('正在采用…');
    setIssue('');
    const current = ticket.current;
    try {
      await onAdopt({ ...current, text });
      setSaved(current.key);
    } catch (e) {
      setIssue(fail(e));
    } finally {
      busy.current = false;
      setAction('');
    }
  }
  const status = pending
    ? phase === 'starting'
      ? '正在提交…'
      : phase === 'reading'
        ? '正在读取结果…'
        : '正在核对…'
    : phase === 'missing'
      ? '未查到原任务'
      : checking
        ? state.pending
          ? '停止待确认'
          : '执行待核对'
        : adopted
          ? '已采用'
          : stale && text
            ? '旧版草稿'
            : text
              ? onAdopt
                ? '待采用'
                : '已生成'
              : state.label;
  const content = text || view?.preview?.text;
  return (
    <section className="ksf-quick" aria-label={label}>
      <div className="ksf-quick-row">
        {phase !== 'idle' && (
          <span role="status" className="ksf-quick-status" data-done={adopted}>
            <i data-moving={pending || running} />
            {status}
          </span>
        )}
        {pending ? null : checking ? (
          ticket.current && (
            <Button onClick={() => connect('lookup', ticket.current!)}>核对原任务</Button>
          )
        ) : running ? (
          <Button onClick={() => connect('cancel', ticket.current!)}>停止</Button>
        ) : (
          <Button
            variant={text ? 'outlined' : 'solid'}
            tone={text ? 'neutral' : 'primary'}
            disabled={!!action}
            onClick={() => start(phase === 'missing' && !stale)}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
              <path d="M10 3Q11 12 20 13Q11 14 10 23Q9 14 0 13Q9 12 10 3M19 0Q20 5 24 5Q20 6 19 10Q18 6 14 5Q18 5 19 0" />
            </svg>
            {phase === 'idle'
              ? label
              : phase === 'missing' && !stale
                ? '按原请求重试'
                : stale
                  ? '用最新材料生成'
                  : '重新生成'}
          </Button>
        )}
      </div>
      {content && !adopted && (
        <div className="ksf-quick-text" tabIndex={0}>
          {content}
          {!text && <b />}
        </div>
      )}
      {stale && <div role="alert">材料版本已变化，请重新生成后再采用。</div>}
      {(issue || task?.error?.message) && <div role="alert">{issue || task?.error?.message}</div>}
      {text && !adopted && (
        <div className="ksf-quick-row">
          <Button
            variant="text"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                setCopy('已复制');
              } catch {
                setCopy('请手动复制');
              }
            }}
          >
            {copy || '复制'}
          </Button>
          {onAdopt && !adopted && (
            <Button tone="primary" variant="solid" disabled={stale || !!action} onClick={adopt}>
              {action || adoptLabel}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
