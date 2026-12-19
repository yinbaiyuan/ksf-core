import { documentKind } from '../projects/governance/layout.js';
import { document, identifier, snapshot } from '../projects/governance/model.js';

// Only indexed governance tasks have this identity. A free-form checkpoint
// or a chat archive ID must never be interpreted as a task.
export function validProjectTask(value) {
  return value && Object.keys(value).length === 3 &&
    identifier(value.projectId) && identifier(value.taskId) &&
    typeof value.path === 'string' && value.path.length <= 4096 &&
    value.path.startsWith('项目/') && documentKind(value.path) === 'task';
}

export function projectTask(root, project, path) {
  if (project?.scope !== 'current' || documentKind(path) !== 'task' ||
      !path.startsWith('项目/' + project.name + '/')) return;
  try {
    const read = file => document(root, file, snapshot(root, file).bytes).metadata;
    const task = read(path), main = '项目/' + project.name + '/project.md';
    if (task.kind !== 'task' || task.project?.path !== main || !task.milestone?.path) return;
    const card = read(main);
    if (card.kind !== 'project' || card.id !== task.project.id ||
        !card.milestones?.some(m => m.id === task.milestone.id && m.path === task.milestone.path)) return;
    const stage = read(task.milestone.path);
    if (stage.id !== task.milestone.id || !stage.tasks?.some(t => t.path === path && t.id === task.id)) return;
    const ref = { path, projectId: card.id, taskId: task.id };
    if (validProjectTask(ref)) return ref;
  } catch { /* A moved, missing or invalid task has no verified association. */ }
}
