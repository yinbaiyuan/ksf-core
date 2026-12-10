// Legacy identities are accepted only when reading historical evidence or an
// explicit migration. Current object inputs always use the current schema.
export function currentObjectId(id) {
  return typeof id === 'string' ? id.replace(/^(?:workflow|cooperation)\./, 'assistant.')
    .replace(/^partner\.ksf\.runtime$/, 'assistant.ksf.entry')
    .replace(/^competency\.ksf\.cooperation-design$/, 'competency.ksf.assistant-design')
    .replace(/^competency\.ksf\.workflow-design$/, 'competency.ksf.assistant-design')
    .replace(/^partner\.ksf\.object-designer$/, 'partner.ksf.ability-manager') : id;
}

export function currentTargetKey(key) {
  return typeof key === 'string' ? key.replace(/^(ability:.*:)([^:]+)$/, (_, prefix, id) => prefix + currentObjectId(id)) : key;
}
export function currentReference(ref) {
  if (typeof ref !== 'string') return ref;
  const prefix = ['+', '#'].includes(ref[0]) ? ref[0] : '';
  const [id, ...version] = ref.slice(prefix.length).split('@');
  return prefix + [currentObjectId(id), ...version].join('@');
}
export function currentObjectPath(path) {
  if (typeof path !== 'string') return path;
  return path.replace(/^\.agents\/core\/abilities\/partners\/ksf-runtime\/partner\.md$/, '.agents/core/abilities/assistants/ksf-entry/assistant.md').replace(/(^|\/)协同(?=\/|$)/g, '$1助理').replace(/(^|\/)cooperations(?=\/|$)/g, '$1assistants').replace(/(^|\/)cooperation\.md$/g, '$1assistant.md').replace(/(^|\/)cooperation\./g, '$1assistant.').replace(/cooperation-design/g, 'assistant-design').replace(/(^|\/)工作流(?=\/|$)/g, '$1助理')
    .replace(/(^|\/)workflows(?=\/|$)/g, '$1assistants')
    .replace(/(^|\/)workflow\.md$/g, '$1assistant.md')
    .replace(/(^|\/)workflow\./g, '$1assistant.')
    .replace(/(^|\/)workflow-design(?=\/|$)/g, '$1assistant-design')
    .replace(/competency\.ksf\.workflow-design/g, 'competency.ksf.assistant-design')
    .replace(/(^|\/)ksf-object-designer(?=\/|$)/g, '$1ability-manager')
    .replace(/partner\.ksf\.object-designer/g, 'partner.ksf.ability-manager');
}
