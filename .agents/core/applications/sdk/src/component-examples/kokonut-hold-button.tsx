import {useState} from 'react';
import {Button} from '@ksf/sdk/button';
import {HoldButton} from '@ksf/sdk/motion-button';
export default function Example() {
  const [done, setDone] = useState(false);
  const [attempt, setAttempt] = useState(0);
  return (
    <div style={{display: 'grid', gap: 16, justifyItems: 'start'}}>
      <HoldButton key={attempt} onConfirm={() => setDone(true)} disabled={done}>确认归档</HoldButton>
      <output aria-live="polite">
        {done ? '已确认，可重置再试' : '按住鼠标、空格或回车 1.2 秒模拟归档。提前松开、移出按钮或按 Esc 取消。'}
      </output>
      <Button variant="text" onClick={() => { setDone(false); setAttempt(n => n + 1); }}>重置</Button>
      <HoldButton disabled onConfirm={() => {}}>不可操作</HoldButton>
    </div>
  );
}
