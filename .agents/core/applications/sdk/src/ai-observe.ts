import type { AITask, createAIClient, DeliveryReceipt } from './ai-tasks';
export interface AITaskView {
  task: AITask;
  /** A receipt update does not represent another generation. */
  change?: 'delivery';
  preview?: { aiTaskId: string; attemptId: string; text: string };
}
type Client = Pick<ReturnType<typeof createAIClient>, 'watch'> &
  Partial<Pick<ReturnType<typeof createAIClient>, 'deliveries' | 'get'>>;

// One observer feeds every view. Restart from cursor zero for a fresh mount.
export async function observeAITask(
  client: Client,
  id: string,
  publish: (view: AITaskView) => void,
  signal: AbortSignal,
) {
  if (signal.aborted) return;
  let pending: AITask | undefined;
  let recovering: AITask | undefined;
  let early: DeliveryReceipt | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  function close() {
    closed = true;
    clearTimeout(timer);
    unsubscribe?.();
    signal.removeEventListener('abort', close);
  }
  function confirmed(receipt: DeliveryReceipt) {
    if (
      closed ||
      signal.aborted ||
      receipt.aiTaskId !== id ||
      receipt.status !== 'delivered' ||
      !receipt.confirmedAt
    )
      return;
    if (!pending) {
      early = receipt;
      return;
    }
    if (receipt.deliveryId !== pending.delivery?.deliveryId) return;
    close();
    try {
      publish({ task: { ...pending, delivery: receipt }, change: 'delivery' });
    } catch (error) {
      console.error('收稿状态更新失败', error);
    }
  }
  function accept(view: AITaskView) {
    const task = view.task;
    recovering = ['reconciling','failed','cancelled'].includes(task.status) &&
      task.execution.attempts.at(-1)?.stopConfirmed === false ? task : undefined;
    if (task.status === 'succeeded' && task.delivery?.status === 'pending' && task.delivery.aiTaskId === id) {
      if (early?.deliveryId === task.delivery.deliveryId) {
        publish({ ...view, task: { ...task, delivery: early } });
        return;
      }
      pending = task;
    }
    publish(view);
  }

  // Manual collection in another tab and a background receiver can both
  // confirm outside this client. Back off while the receipt is pending.
  function follow(delay: number) {
    if (closed || !client.get) return;
    timer = setTimeout(async () => {
      let current: AITask | undefined;
      try {
        current = await client.get?.(id);
      } catch {
        /* A transient read failure cannot invalidate a saved result. */
      }
      if (closed || signal.aborted) return;
      if (current?.aiTaskId === id && recovering) {
        // A late receipt can release a slot after watch ended. Do not switch
        // attempts, replay generation, or reopen an already terminal task.
        const attempt = current.execution?.attempts.at(-1);
        if (attempt && attempt.attemptId === recovering.execution.attempts.at(-1)?.attemptId &&
            current.revision > recovering.revision &&
            (current.status === recovering.status || recovering.status === 'reconciling')) {
          try { accept({task:current}); }
          catch (error) { close(); console.error('任务状态更新失败', error); return; }
          if (!pending && !recovering) { close(); return; }
          if (pending) { follow(2000); return; }
        }
      } else if (current?.aiTaskId === id && current.delivery) confirmed(current.delivery);
      follow(Math.min(delay * 2, 30000));
    }, delay);
    (timer as unknown as { unref?: () => void }).unref?.();
  }

  // Subscribe before reading the first page so an in-flight read cannot
  // replace a newer acknowledgement with its older pending snapshot.
  const unsubscribe = client.deliveries?.onDelivered(id, confirmed);
  signal.addEventListener('abort', close, { once: true });
  try {
    await replay(client, id, accept, signal);
    if ((pending || recovering) && !closed && (client.get || (pending && unsubscribe))) follow(2000);
    else close();
  } catch (error) {
    close();
    throw error;
  }
}

async function replay(client: Client, id: string, publish: (view: AITaskView) => void, signal: AbortSignal) {
  let preview: AITaskView['preview'];
  let cursor = 0;
  for await (const batch of client.watch(id, { signal })) {
    if (signal.aborted) return;
    const task = batch.snapshot;
    if (task.aiTaskId !== id) throw Error('任务编号不一致');
    const more = batch.hasMore ?? batch.afterSeq < task.revision;
    if (
      !Number.isSafeInteger(batch.afterSeq) ||
      batch.afterSeq < cursor ||
      (more && batch.afterSeq === cursor)
    )
      throw Error('任务事件游标未正确推进');
    const attempt = task.execution.attempts.at(-1)?.attemptId;
    if (preview?.attemptId !== attempt || task.status !== 'running') preview = undefined;
    // Event pages may overlap, but never publish a partial page across a gap.
    let seen = cursor;
    for (const e of batch.events) {
      if (!Number.isSafeInteger(e.seq) || e.seq < 1 || e.seq > batch.afterSeq)
        throw Error('任务事件序号无效');
      if (e.seq <= seen) continue;
      if (e.seq !== seen + 1) throw Error('任务事件序号不连续，请重新读取原任务');
      seen = e.seq;
      if (
        task.status === 'running' &&
        attempt &&
        e.type === 'text-delta' &&
        e.attemptId === attempt &&
        e.text
      ) {
        preview = { aiTaskId: id, attemptId: attempt, text: (preview?.text ?? '') + e.text };
      }
    }
    if (seen !== batch.afterSeq) throw Error('任务事件序号与游标不一致');
    cursor = batch.afterSeq;
    // Every page carries the latest snapshot. Only a running attempt can
    // contribute a partial preview before we finish replaying this backlog.
    if (more && task.status !== 'running') continue;
    publish({ task, preview });
  }
}
