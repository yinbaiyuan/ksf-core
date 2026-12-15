// KSF scopes CSS at build time and forbids runtime <style> injection.
// Generate app-local, CSS-free entry points. The locked npm sources stay intact.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const modules = new URL('./node_modules/', import.meta.url);
const output = new URL('.cache/abilities-graph/', modules);
await mkdir(output, { recursive: true });
for (const name of ['float-tooltip', 'three-render-objects', '3d-force-graph', 'force-graph']) {
  const source = await readFile(new URL(name + '/dist/' + name + '.mjs', modules), 'utf8');
  const inject = /^styleInject\(css_\w+\);$/gm;
  if (source.match(inject)?.length !== 1) throw new Error('请复核图谱依赖的样式入口 ' + name);
  const scoped = source
    .replace(inject, '')
    .replace(/from '(three-render-objects|float-tooltip)'/g, "from './$1.mjs'");
  await writeFile(new URL(name + '.mjs', output), scoped);
}
