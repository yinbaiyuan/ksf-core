export type Connection = {
  id: string;
  kind: 'api' | 'codex' | 'agy';
  enabled: boolean;
  concurrency: number;
  protocolId?: string;
  baseURL?: string;
  credentialRef?: string;
  executablePath?: string;
  codexHome?: string;
};
export const codexLabel = '本机 Codex（App Server）';

// Only filter the settings view. The full lists remain the source for writes and ID checks.
export function codexSettings<T extends { executorId: string }>(connections: Connection[], profiles: T[]) {
  const hidden = new Set(connections.filter((item) => item.kind === 'api').map((item) => item.id));
  return {
    connections: connections.filter((item) => item.kind !== 'api'),
    profiles: profiles.filter((item) => !hidden.has(item.executorId)),
  };
}

// Keep empty connections and unresolved references visible while either list is being edited.
export function groupProfiles<T extends { executorId: string }>(connections: Connection[], profiles: T[]) {
  const groups = connections.map((connection) => ({ connection, profiles: [] as T[] }));
  const byId = new Map(groups.map((group) => [group.connection.id, group.profiles]));
  const unbound: T[] = [];
  for (const profile of profiles) (byId.get(profile.executorId) ?? unbound).push(profile);
  return { groups, unbound };
}

export type CodexModel = {
  model: string;
  name: string;
  isDefault: boolean;
  efforts: string[];
  defaultEffort: string | null;
};

export function resolveModel(models: CodexModel[], selection: { model?: string; reasoningEffort?: string }) {
  const fallback = models.find((item) => item.isDefault);
  const current = selection.model ? models.find((item) => item.model === selection.model) : fallback;
  const missing = !!selection.model && !current;
  const unsupported = !!selection.reasoningEffort && !current?.efforts.includes(selection.reasoningEffort);
  return { fallback, current, missing, unsupported };
}

// Only an explicit creation has no original ID. Never turn a stale edit into an insert.
export function saveSettingsItem<T extends { id: string }>(
  items: readonly T[],
  originalId: string | undefined,
  draft: T,
): T[] {
  if (draft.id !== originalId && items.some((item) => item.id === draft.id)) {
    throw new Error('该 ID 已被使用，请换一个 ID 或返回列表编辑已有项。');
  }
  if (originalId === undefined) return [...items, draft];
  const index = items.findIndex((item) => item.id === originalId);
  if (index < 0) throw new Error('原条目已删除或改名，请返回列表核对。');
  return items.map((item, i) => (i === index ? draft : item));
}
