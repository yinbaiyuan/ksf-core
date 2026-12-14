// Completion receipts may include earlier occurrences and corrections.
// Preserve the existing day scope and use one current record per task.
export function completedToday(workspace, day) {
  if (!day || workspace.date !== day) return [];
  const entries = new Map();
  for (const item of workspace.execution?.completed || []) {
    if (item.currentStatus === 'completed') entries.set(item.taskId, item);
  }
  if (!entries.size) return [];
  return workspace.tasks
    .filter(task => task.status === 'completed' && entries.has(task.id))
    .map(task => ({ task, when: entries.get(task.id).completionDate }))
    .sort((a, b) => (b.when?.value || '').localeCompare(a.when?.value || ''));
}

// The same project keeps its accent even after a filter or reorder.
export function projectInk(id) {
  if (!id) return 'neutral';
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return ['blue', 'iris', 'teal', 'amber', 'berry'][hash % 5];
}
