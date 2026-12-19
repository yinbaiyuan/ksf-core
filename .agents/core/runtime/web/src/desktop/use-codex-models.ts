import { useEffect, useState } from 'react';
import { createWorkbenchClient } from '../apps/request-client';
import type { CodexModel } from './ai-connection.ts';
import { settingsError } from './settings-controls';

const client = createWorkbenchClient();
type Reply = { key: string; models?: CodexModel[]; error?: string };

export function useCodexModels(executorId?: string, ifMatch?: string | null) {
  const [reply, setReply] = useState<Reply>();
  const [attempt, retry] = useState(0);
  const key = JSON.stringify([executorId, ifMatch, attempt]);
  useEffect(() => {
    setReply(undefined);
    if (!executorId || !ifMatch) return;
    const controller = new AbortController();
    const { signal } = controller;
    client
      .request<{ models: CodexModel[] }>('/api/ai/models', { executorId, ifMatch }, signal)
      .then(({ models }) => {
        if (!Array.isArray(models) || !models.length) throw new Error('Codex 未返回可用模型。');
        if (!signal.aborted) setReply({ key, models });
      })
      .catch((e) => {
        if (!signal.aborted) setReply({ key, error: settingsError(e) });
      });
    return () => controller.abort();
  }, [executorId, ifMatch, key]);
  const result = reply?.key === key ? reply : undefined;
  return { models: result?.models, error: result?.error, refresh: () => retry((n) => n + 1) };
}
