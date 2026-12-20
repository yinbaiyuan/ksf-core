import type { AIRequest, createAIClient } from './ai-tasks';

export type QuickCall = {
  op: 'start' | 'lookup' | 'events' | 'get' | 'cancel' | 'result';
  key: string;
  version: string;
  after?: number;
};
export type QuickTransport = (request: QuickCall) => Promise<unknown>;
type Client = Pick<
  ReturnType<typeof createAIClient>,
  'lookup' | 'submit' | 'events' | 'get' | 'cancel' | 'readResult'
>;

/** Bind to a single authorized business object in the app backend. */
export function createAIQuickAction(
  ai: Client,
  config: {
    scope: string;
    prepare: (version: string) => Promise<Pick<AIRequest, 'profileId' | 'instruction' | 'inputs'>>;
  },
): QuickTransport {
  return async ({ op, key, version, after = 0 }) => {
    if (
      !config.scope ||
      typeof key !== 'string' ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(key) ||
      typeof version !== 'string' ||
      !version ||
      !Number.isSafeInteger(after) ||
      after < 0
    )
      throw Error('任务标识或版本无效');
    const idempotencyKey = JSON.stringify(['quick', config.scope, version, key]);
    if (idempotencyKey.length > 256) throw Error('任务标识过长');
    const previous = await ai.lookup(idempotencyKey);
    if (op === 'lookup') return previous?.aiTaskId ?? null;
    if (op === 'start') {
      if (previous) return previous.aiTaskId;
      const { profileId, instruction, inputs } = await config.prepare(version);
      if (!profileId || !instruction.trim() || !inputs.length)
        throw Error('请检查调用方案、指令和项目材料');
      const task = await ai.submit({
        contractVersion: 'ai-task-v1',
        idempotencyKey,
        profileId,
        instruction,
        inputs,
        outputSpec: { format: 'text', mediaType: 'text/plain' },
      });
      return task.aiTaskId;
    }
    if (!previous) throw Error('未找到原任务，请核对项目与版本');
    const id = previous.aiTaskId;
    switch (op) {
      case 'events':
        return ai.events(id, after);
      case 'get':
        return ai.get(id);
      case 'cancel':
        return ai.cancel(id);
      case 'result': {
        const result = await ai.readResult(id);
        if (result.format !== 'text' || typeof result.value !== 'string' || !result.value.trim())
          throw Error('未取得有效的文本结果');
        return result.value;
      }
      default:
        throw Error('不支持的任务操作');
    }
  };
}
