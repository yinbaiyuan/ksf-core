// Inspect JSX without evaluating application modules. Only request the SDK's build
// parser for consumers of the window toolbar, so backend-only checks stay light.
const prop = (node, name) => {
  const attribute = node.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === name);
  return attribute?.value?.type === 'JSXExpressionContainer' ? attribute.value.expression : attribute?.value;
};

export async function checkToolbar(file, source, add) {
  if (!/\.[jt]sx$/.test(file) || !source.includes('@ksf/sdk/window-toolbar')) return;
  let parseSync;
  try {
    ({ parseSync } = await import('rolldown/utils'));
  } catch (error) {
    // The source check can run without the build toolchain installed.
    if (!['ERR_MODULE_NOT_FOUND', 'ERR_PACKAGE_PATH_NOT_EXPORTED'].includes(error.code)) throw error;
  }
  if (!parseSync) {
    add(
      'warning',
      'APP_TOOLBAR_REVIEW',
      '缺少 JSX 解析工具，请按 SDK 设计规范第 7、8、10 章人工核对主工具栏。',
      file,
    );
    return;
  }
  const { program, errors } = parseSync(file, source);
  if (errors.length) {
    add('warning', 'APP_TOOLBAR_REVIEW', '无法解析工具栏所在文件，请检查 JSX 并核对主工具栏。', file);
    return;
  }
  const imports = new Map();
  const namespaces = new Set();
  const lineIcons = new Set();
  for (const node of program.body) {
    if (node.type !== 'ImportDeclaration') continue;
    if (node.source.value === 'lucide-react') {
      for (const spec of node.specifiers) lineIcons.add(spec.local.name);
    }
    if (node.source.value !== '@ksf/sdk/window-toolbar') continue;
    for (const spec of node.specifiers) {
      if (spec.type === 'ImportSpecifier') imports.set(spec.local.name, spec.imported.name);
      if (spec.type === 'ImportNamespaceSpecifier') namespaces.add(spec.local.name);
    }
  }
  function inspect(node) {
    const name = node.name;
    const component =
      name.type === 'JSXMemberExpression' && namespaces.has(name.object.name)
        ? name.property.name
        : imports.get(name.name);
    const warn = (reason) => {
      const line = source.slice(0, node.start).split('\n').length;
      add(
        'warning',
        'APP_TOOLBAR_ARTWORK',
        `第 ${line} 行${reason}。对照时间管理，用 navigation 和 StackedTool 提供独立写实物件，核对窄窗收纳。见 SDK 设计规范第 7、8、10 章。`,
        file,
      );
    };
    if (component === 'WindowToolbar' && prop(node, 'layout')?.value === 'stacked') {
      const actions = prop(node, 'actions');
      if (actions && !(actions.type === 'ArrayExpression' && !actions.elements.length))
        warn('高工具栏使用了普通 actions，可能出现线性图标和整块选中底');
    }
    if (component === 'StackedTool') {
      const art = prop(node, 'artwork');
      if (
        (!art && !node.attributes.some((a) => a.type === 'JSXSpreadAttribute')) ||
        (art?.type === 'Literal' && !art.value) ||
        (art?.type === 'Identifier' && art.name === 'undefined')
      )
        warn('主工具缺少 artwork');
      const glyph = art?.openingElement;
      if (
        glyph &&
        (lineIcons.has(glyph.name.name ?? glyph.name.object?.name) ||
          (glyph.name.name === 'svg' &&
            prop(glyph, 'stroke')?.value === 'currentColor' &&
            prop(glyph, 'fill')?.value === 'none'))
      )
        warn('主工具直接使用了线性图标');
    }
  }
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'JSXOpeningElement') inspect(node);
    for (const child of Object.values(node)) if (child && typeof child === 'object') visit(child);
  }
  visit(program);
}
