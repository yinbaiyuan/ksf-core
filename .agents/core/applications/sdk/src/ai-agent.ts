import type { AIReasoningEffort, AISelection } from './ai-tasks';
export interface AgentConnection {
  connectionId: string;
  available: boolean;
  reason?: string;
  profileIds: string[];
  /** UTF-8 limits for the instruction and final JSON envelope, excluding file bytes. */
  limits?: { profileId: string; instructionBytes: number; responseBytes: number }[];
  write: boolean;
  network: boolean;
  ksf: boolean;
  desktop: boolean;
}
export interface AgentOptions {
  /** Required when the app has multiple available Codex connections. */
  connectionId?: string;
  cwd?: string;
  readOnly?: boolean;
  network?: boolean;
  ksf?: boolean;
  limited?: boolean;
  lookup?: 'strict' | 'parent';
  mode?: 'independent' | 'reference' | 'advance';
  target?: string;
  /** show persists the conversation in the user's Desktop project. Control stays in the app. */
  desktop?: 'off' | 'show';
}
export interface AgentSession extends AgentOptions {
  sessionId: string;
  createdAt: number;
  archived?: boolean;
  needsNewSession?: boolean;
}
export type AgentMaterial = {
  name?: string;
  optional?: boolean;
  description?: string;
  image?: boolean;
  sha256?: string;
} & (
  | { data: unknown }
  | { url: string }
  | { base64: string }
  | { path: string; snapshot?: boolean }
  | { runId: string; file: string }
);
export interface AgentRequest {
  sessionId: string;
  instruction: string;
  profileId?: string;
  model?: string;
  reasoningEffort?: AIReasoningEffort;
  key?: string;
  materials?: AgentMaterial[];
  interactive?: boolean;
  wake?: boolean;
  timeoutMs?: number;
  interactionMs?: number;
  readOnly?: boolean;
  network?: boolean;
  corrections?: number;
  output?: {
    text?: boolean;
    json?: Record<string, unknown>;
    optional?: ('text' | 'json')[];
    files?: {
      count?: number;
      purpose?: string;
      name: string;
      optional?: boolean;
      minBytes?: number;
      maxBytes?: number;
      sha256?: string;
      schema?: Record<string, unknown>;
      width?: number;
      height?: number;
    }[];
  };
}
export interface AgentRun<T = unknown> {
  runId: string;
  desktopThreadId?: string;
  sessionId: string;
  version: number;
  createdAt: number;
  finishedAt?: number;
  status:
    | 'queued'
    | 'running'
    | 'waiting'
    | 'cancelling'
    | 'succeeded'
    | 'failed'
    | 'cancelled'
    | 'blocked'
    | 'unknown';
  instruction?: string;
  closed?: boolean;
  historyIncomplete?: boolean;
  wakeFailed?: boolean;
  deleted?: boolean;
  usage?: { inputTokens: number; outputTokens: number; totalTokens: number };
  evidence?: { at: number; outcome: 'completed' | 'not_completed' | 'partial' | 'unknown'; note: string };
  resolution?: { at: number; kind: 'manual' | 'verified'; outcome?: 'completed' | 'not_completed' };
  optionalMissing?: string[];
  missingMaterials?: string[];
  progress?: string;
  needed?: string;
  pendingTools?: string[];
  correction?: number;
  stopReason?: string;
  question?: {
    kind?: 'confirmation' | 'input' | 'permission';
    expiresAt?: number;
    id: string;
    questions: { id: string; question: string; options?: { label: string; description: string }[] }[];
  };
  events: { seq?: number; at: number; type: string; data?: unknown }[];
  text?: string;
  json?: T;
  error?: string;
  issues?: string[];
  files?: {
    name: string;
    purpose?: string;
    size: number;
    sha256: string;
    disposition?: 'accepted' | 'discarded';
    expiresAt?: number;
    expired?: boolean;
  }[];
  /** All files have been processed, including discarded files. */
  settledAt?: number;
  /** All files were accepted. */
  acceptedAt?: number;
  expiresAt?: number;
  cleaned?: boolean;
}
export function agentClient(call: <T>(method: string, ...args: unknown[]) => Promise<T>, defaults: AISelection = {}) {
  const request = <T>(action: string, input: unknown = {}) => call<T>('agent', action, input);
  const submit = <T = unknown>(input: AgentRequest) =>
    request<AgentRun<T>>('submit', {
      ...input,
      model: input.model ?? defaults.model,
      reasoningEffort: input.reasoningEffort ?? defaults.reasoningEffort,
    });
  const get = <T = unknown>(runId: string) => request<AgentRun<T>>('get', { runId });
  async function wait<T = unknown>(runId: string, onChange?: (run: AgentRun<T>) => void, signal?: AbortSignal) {
    let version = -1;
    for (;;) {
      signal?.throwIfAborted();
      const run = await get<T>(runId);
      if (version !== run.version) {
        onChange?.(run);
        version = run.version;
      }
      if (run.finishedAt != null || run.status === 'waiting') return run;
      await new Promise((resolve) => setTimeout(resolve, 750));
    }
  }
  async function readFile(runId: string, name: string) {
    const file = (await get(runId)).files?.find((f) => f.name === name);
    if (!file) throw Error('未找到成果。');
    const bytes = new Uint8Array(file.size);
    for (let offset = 0; offset < bytes.length; ) {
      const part = await request<{ base64: string; offset: number; size: number }>('read', { runId, name, offset });
      const raw = atob(part.base64);
      if (!raw.length || part.offset !== offset || part.size !== file.size) throw Error('成果分段不一致。');
      bytes.set(
        Uint8Array.from(raw, (c) => c.charCodeAt(0)),
        offset,
      );
      offset += raw.length;
    }
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    if (Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, '0')).join('') !== file.sha256)
      throw Error('成果校验失败。');
    return bytes;
  }
  const events = (runId: string, offset = 0) =>
    request<{ events: AgentRun['events']; nextOffset?: number; finished: boolean; historyIncomplete?: boolean }>(
      'events',
      { runId, offset },
    );
  async function* subscribe(runId: string, offset = 0, signal?: AbortSignal) {
    let version = -1;
    for (;;) {
      signal?.throwIfAborted();
      const run = await get(runId);
      if (run.version !== version || run.finishedAt != null) {
        version = run.version;
        for (;;) {
          signal?.throwIfAborted();
          const page = await events(runId, offset);
          if (page.historyIncomplete) throw Error('执行记录不完整。');
          for (const event of page.events) {
            signal?.throwIfAborted();
            offset = event.seq ?? offset + 1;
            yield event;
          }
          if (page.nextOffset == null) {
            if (page.finished) return;
            break;
          }
          offset = page.nextOffset;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 750));
    }
  }
  return {
    describe: () => request<AgentConnection[]>('describe'),
    events,
    subscribe,
    create: (options: AgentOptions = {}) => request<AgentSession>('create', options),
    archive: (sessionId: string) => request<AgentSession>('archive', { sessionId }),
    list: () => request<AgentSession[]>('list'),
    history: (sessionId: string) => request<AgentRun[]>('history', { sessionId }),
    submit,
    get,
    wait,
    async run<T = unknown>(input: AgentRequest) {
      return wait<T>((await submit(input)).runId);
    },
    steer: (runId: string, text: string, materials?: AgentMaterial[]) =>
      request<AgentRun>('steer', { runId, text, materials }),
    permission: (runId: string, id: string, decision: 'decline' | 'cancel') =>
      request<AgentRun>('answer', { runId, id, answers: { permission: decision } }),
    confirm: (runId: string, id: string, approve: boolean) =>
      request<AgentRun>('answer', { runId, id, answers: { confirm_action: approve ? 'approve' : 'decline' } }),
    answer: (runId: string, id: string, answers: Record<string, string>) =>
      request<AgentRun>('answer', { runId, id, answers }),
    evidence: (runId: string, outcome: NonNullable<AgentRun['evidence']>['outcome'], note: string) =>
      request<AgentRun>('evidence', { runId, outcome, note }),
    cancel: (runId: string) => request<AgentRun>('cancel', { runId }),
    ack: (runId: string, names?: string[], release = false) => request<AgentRun>('ack', { runId, names, release }),
    discard: (runId: string, names?: string[], release = false) =>
      request<AgentRun>('ack', { runId, names, discard: true, release }),
    async once<T>(runId: string, key: string, input: unknown, perform: (key: string) => Promise<T>) {
      const ref = { runId, key, input: structuredClone(input) };
      const state = await request<{ state: string; receipt: T }>('operation', ref);
      if (state.state === 'done') return state.receipt;
      if (state.state !== 'reserved')
        throw Object.assign(Error('业务结果待核对，禁止重复执行。'), { code: 'AI_AGENT_UNKNOWN' });
      const receipt = await perform(key);
      if (receipt === undefined) throw Object.assign(Error('需要业务回执。'), { code: 'AI_AGENT_UNKNOWN' });
      return (await request<{ receipt: T }>('operation', { ...ref, receipt })).receipt;
    },
    async reconcileOperation(runId: string, key: string, input: unknown, receipt: unknown) {
      if (receipt === undefined) throw Object.assign(Error('需要业务回执。'), { code: 'AI_AGENT_UNKNOWN' });
      return request('operation', { runId, key, input, receipt });
    },
    retain: (runId: string, days: number) => request<AgentRun>('retain', { runId, days }),
    async copyFiles(runId: string, save: (name: string, bytes: Uint8Array) => Promise<void>, names?: string[]) {
      const selected = names ?? (await get(runId)).files?.filter((f) => !f.expired).map((f) => f.name) ?? [];
      if (!selected.length) return selected;
      const protect = () => request('copy', { runId, names: selected });
      await protect();
      // Keep the entire batch available during a slow application write. A
      // lost client stops renewing, so it cannot pin temporary files forever.
      const timer = setInterval(() => void protect().catch(() => {}), 5 * 60 * 1000);
      try {
        for (const name of selected) await save(name, await readFile(runId, name));
        await protect();
        return selected;
      } finally {
        clearInterval(timer);
      }
    },
    async readFiles(runId: string, names?: string[]) {
      const files = names ?? (await get(runId)).files?.map((f) => f.name) ?? [];
      const result = new Map<string, Uint8Array>();
      for (const name of files) result.set(name, await readFile(runId, name));
      return result;
    },
    readFile,
  };
}
