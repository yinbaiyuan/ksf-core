import { createCodexConversationsClient } from '@ksf/sdk/codex-conversations';
import { types, identity, prompt } from './model.js';

const ref = (n) => ({ type: n.id.split('.')[0], ref: n.id + '@' + n.version, source: n.source });
export function activate(context) {
  const readObject = (params) => context.services.call('assets', 'readObject', [params]);
  const listObjects = (params) => context.services.call('assets', 'listObjects', [params]);
  const checkObject = (params) => context.services.call('assets', 'checkObject', [params]);
  const chat = createCodexConversationsClient(context);
  let projectlessCreate = false;
  async function selection(input) {
    if (!Array.isArray(input) || !input.length) throw Error('请选择本次使用的能力');
    const members = [];
    for (const n of new Map(input.map((n) => [identity(n), n])).values()) {
      const { data, errors } = await readObject(ref(n));
      const o = data.object;
      if (
        identity(o) !== identity(n) ||
        o.definition_digest !== n.definition_digest ||
        o.user_revision !== n.user_revision
      )
        throw Error(o.metadata.name + ' 的定义有变化，请刷新后重新选择');
      if (o.metadata.status !== 'active' || errors?.length)
        throw Error(o.metadata.name + ' 不可用，' + (errors?.[0]?.message ?? '请核对状态'));
      members.push({ ...o.metadata, id: o.id, version: o.version, source: o.source, type: ref(o).type });
    }
    return members;
  }
  return {
    async call(method, p = {}) {
      switch (method) {
        case 'directory': {
          const rows = [],
            issues = [];
          // Older hosts ignore includeAllTypes. Reuse that first response instead of probing twice.
          const kinds = Object.keys(types);
          for (const type of kinds) {
            const res = await listObjects({
              type,
              source: 'effective',
              includeRelations: true,
              includeAllTypes: type === kinds[0],
            });
            if (res.errors?.length) issues.push(...res.errors.map((e) => e.message));
            if (res.data.allTypes === true) {
              // Keep the existing type order for deterministic initial node positions.
              for (const kind of kinds) rows.push(...res.data.objects.filter((n) => n.type === kind));
              break;
            }
            rows.push(...res.data.objects.map((n) => ({ ...n, type })));
          }
          return { rows, issues };
        }
        case 'relations': {
          if (!Array.isArray(p.items) || p.items.length > 8) throw Error('引用查询超出范围');
          const result = [];
          for (const n of p.items) {
            try {
              const res = await checkObject(ref(n));
              result.push({
                key: identity(n),
                references: res.data.references,
                issue: res.errors?.[0]?.message,
              });
            } catch (e) {
              result.push({ key: identity(n), references: [], issue: e.message });
            }
          }
          return result;
        }
        case 'projects': {
          const list = await context.services.call('projects', 'list', [{ scope: 'current' }]);
          return list.data.projects.map((x) => x.name);
        }
        case 'copy':
          return prompt(await selection(p.members), p.question, p.project);
        case 'prepare':
          if (p.project === null && !projectlessCreate) throw Error('当前 Core 尚未支持无项目召唤，请更新 Core 或选择项目。');
          return prompt(await selection(p.members), p.question, p.project);
        case 'chat.check': {
          const result = await chat.check({ intent: 'create' });
          projectlessCreate = result.projectlessCreate === true;
          return result;
        }
        case 'chat.operation':
          return chat.operation(p.operationId);
        case 'chat.open':
          return chat.openDesktop(p.threadId);
        case 'chat.create': {
          const items = await selection(p.members);
          const unbound = p.project === null;
          const text = prompt(items, p.question, p.project);
          if (text !== p.text || (!unbound && (!p.project?.name || p.project.scope !== 'current')))
            throw Error('调用内容已变化，请重新选择');
          return chat.create({
            operationId: p.operationId,
            text,
            title: '使用能力 · ' + items.map((n) => n.name).join('、').slice(0, 100),
            project: unbound ? null : { name: p.project.name, scope: 'current' },
            ...(unbound ? { includeProjectContext: false } : {}),
          });
        }
        case 'readObject':
          return readObject(p);
        default:
          throw Object.assign(Error('不支持的能力操作'), { code: 'ASSET_METHOD_UNKNOWN' });
      }
    },
  };
}
