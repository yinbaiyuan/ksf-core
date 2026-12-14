import { accessSync, constants, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { invalid, MetadataError } from '../metadata/errors.js';
import { platform } from '../platform/index.js';
import { artifactsName } from '../projects/artifacts.js';
import { stat } from '../projects/storage.js';
import { managedPath } from '../routing/storage.js';
import { digestObject, isSHA } from '../shared/hash.js';
import { project } from './projects.js';

// Read-only checks for a NEW managed delivery. Authorization and the choice of
// owner remain with the caller. Never derive an owner from cwd or create one.
export function filePlacement(root, { path, inbox, verify, before }) {
  if (!path) throw new MetadataError('PLACEMENT_REQUIRED',
    '先核对现有归属。没有合适位置时，建议创建具体项目、知识条目或按主体入档，等待用户选择。');
  if (before !== undefined && (!verify || !isSHA(before))) invalid('--before 需要配合 --verify 并提供检查前的 rootDigest。');
  const parts = path.split('/');
  const [area, owner, folder] = parts;
  if (parts.length < 2 || parts.some(p => !p || p !== p.trim() || p.startsWith('.') ||
      !platform.validSegment(p) || /[\\:\x00-\x1f\x7f]/.test(p))) invalid('需要规范的实例相对文件路径。');
  if (inbox && area !== '@收件箱') invalid('--inbox 只适用于收件箱。');
  if (area === '@收件箱') {
    if (!inbox) throw new MetadataError('PLACEMENT_CONFIRM_INBOX', '仅在用户明确选择暂存后使用 --inbox。');
  } else if (area === '项目' && folder === artifactsName && parts.length >= 4) {
    const { metadata } = project({ root, operation: 'read', name: owner, part: 'metadata' }).data.project;
    if (metadata.status === 'archived') throw new MetadataError('PLACEMENT_ARCHIVED', '归档项目只读。');
  } else if (area === '档案' && owner === '项目') {
    throw new MetadataError('PLACEMENT_ARCHIVED', '归档项目只读。');
  } else if (!['知识', '档案'].includes(area) || parts.length < 3) {
    throw new MetadataError('PLACEMENT_UNMANAGED', '请核对项目成果、知识或档案归属，不能自行指定通用输出目录。');
  }
  const target = managedPath(root, path);
  if (!stat(join(root, area))?.isDirectory()) throw new MetadataError('PLACEMENT_MISSING_ROOT', '请核对实例目录。');
  if (['知识', '档案'].includes(area) && !stat(join(root, area, owner))?.isDirectory()) {
    throw new MetadataError('PLACEMENT_MISSING_OWNER', '请先核对现有归属或按用户选择建立对应的知识或档案位置。');
  }
  const file = stat(target);
  if (verify) {
    if (!file?.isFile() || !file.size) throw new MetadataError('PLACEMENT_MISSING_FILE', '未找到非空交付文件。');
    accessSync(target, constants.R_OK);
  } else if (file) {
    throw new MetadataError('PLACEMENT_CONFLICT', '位置已占用，请核对原件或选择新文件名。');
  }
  // A concurrent task can also change the root. Report drift without attributing or deleting it.
  const rootDigest = digestObject(readdirSync(root).sort());
  return { data: { complete: true, path, target, rootDigest, verified: !!verify,
    ...(verify ? { bytes: file.size } : {}),
    ...(before ? { rootChanged: before !== rootDigest } : {}) }, errors: [] };
}
