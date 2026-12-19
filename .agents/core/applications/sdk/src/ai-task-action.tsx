import { useRef, useState } from 'react';
import { Button } from './button';
import './ai-task-ui.css';

export type TaskAction = () => void | Promise<unknown>;
export function TaskButton({
  action,
  label,
  primary,
  disabled,
}: {
  action: TaskAction;
  label: string;
  primary?: boolean;
  disabled?: boolean;
}) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ label: string; message: string }>();
  async function activate() {
    if (lock.current || disabled) return;
    lock.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (e) {
      setError({ label, message: e instanceof Error ? e.message : '操作失败，请核对任务' });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <span className="ksf-ai-action">
      <Button
        type="button"
        tone={primary ? 'primary' : 'neutral'}
        variant={primary ? 'solid' : 'outlined'}
        disabled={disabled}
        aria-disabled={busy || disabled}
        aria-busy={busy}
        onKeyDown={(event) => {
          // Holding Enter across a stop/check transition must not start a retry.
          if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
        }}
        onClick={activate}
      >
        {busy ? '处理中…' : label}
      </Button>
      {error?.label === label && (
        <span role="alert" className="ksf-ai-alert">
          {error.message}
        </span>
      )}
    </span>
  );
}
