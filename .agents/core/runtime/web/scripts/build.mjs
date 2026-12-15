import { build } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertFrontendHost } from '../../src/web/frontend-policy.js';
import { webSourceDigest } from '../../src/web/assets.js';
import { createUIBootstrap, injectUIBootstrap } from './ui-runtime.mjs';
const directory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(directory);
const bundles = await build();
const chunks = (Array.isArray(bundles) ? bundles : [bundles]).flatMap(bundle => bundle.output ?? []);
// react-draggable sees this external stylesheet marker and skips inline style injection.
// Selection rules live in desktop.css, keeping production style-src 'self'.
const html = readFileSync('dist/index.html', 'utf8').replace('<link rel="stylesheet"', '<link id="react-draggable-style-el" rel="stylesheet"');
writeFileSync('dist/index.html', html);
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const root = JSON.parse(readFileSync('package.json', 'utf8'));
const included = new Set(), pending = Object.keys(root.dependencies);
function locate(name, from = '') {
  let prefix = from;
  while (true) {
    const key = prefix ? `${prefix}/node_modules/${name}` : `node_modules/${name}`;
    if (lock.packages[key]) return key;
    if (!prefix) return null;
    const cut = prefix.lastIndexOf('/node_modules/');
    prefix = cut < 0 ? '' : prefix.slice(0, cut);
  }
}
for (const name of pending) { const key = locate(name); if (key) included.add(key); }
for (const key of included) for (const name of Object.keys(lock.packages[key].dependencies ?? {})) {
  const dependency = locate(name, key); if (dependency) included.add(dependency);
}
const notices = [readFileSync('scripts/licenses/react-bits-aero-shards.txt', 'utf8'), readFileSync('scripts/licenses/kokonutui-drape-background.txt', 'utf8'), readFileSync('scripts/licenses/react-bits-magic-bento.txt', 'utf8'), readFileSync('scripts/licenses/react-bits-glass-icons.txt', 'utf8'), readFileSync('scripts/licenses/shadcn-ui.txt', 'utf8'), readFileSync('scripts/licenses/liquidglass.txt', 'utf8'), readFileSync('scripts/licenses/react-bits-side-rays.txt', 'utf8'), readFileSync('scripts/licenses/cult-ui-gradient-button-group.txt', 'utf8')];
for (const key of [...included].sort()) {
  const pkg = JSON.parse(readFileSync(join(key, 'package.json'), 'utf8'));
  const licenses = readdirSync(key).filter(name => /^(licen[sc]e|copying|notice)(?:[._-]|$)/i.test(name) && statSync(join(key, name)).isFile());
  const supplements = { 'react-remove-scroll-bar@2.3.8': 'react-remove-scroll-bar', 'remark-math@6.0.0': 'remark-math', 'rehype-katex@7.0.1': 'rehype-katex', '@fluentui/react-icons@2.0.347': 'fluentui-system-icons' };
  const supplement = supplements[`${pkg.name}@${pkg.version}`] ? `scripts/licenses/${supplements[`${pkg.name}@${pkg.version}`]}.txt` : null;
  if (!licenses.length && !supplement) throw new Error(`Missing license notice for ${key}; inspect before distributing.`);
  notices.push(`## ${pkg.name}@${pkg.version} (${pkg.license ?? 'see notice'})\n` +
    (licenses.length ? licenses.map(name => readFileSync(join(key, name), 'utf8')).join('\n') : readFileSync(supplement, 'utf8')));
}
writeFileSync('dist/THIRD_PARTY_NOTICES.txt', notices.join('\n\n').replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, ''));
const manifest = JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8'));
const names = new Set(['index.html', 'THIRD_PARTY_NOTICES.txt']);
for (const item of Object.values(manifest)) for (const name of [item.file, ...(item.css ?? []), ...(item.assets ?? [])]) if (name) names.add(name);
const files = Object.fromEntries([...names].sort().map(name => {
  if (!existsSync(join('dist', name))) throw new Error(`Missing bundled asset ${name}`);
  return [name, createHash('sha256').update(readFileSync(join('dist', name))).digest('hex')];
}));
const sourceDigest = webSourceDigest(directory);
const frontendRuntime = createUIBootstrap(manifest, {sourceDigest, files});
const coreVersion = JSON.parse(readFileSync('../../build.json', 'utf8')).version;
assertFrontendHost(frontendRuntime, {coreVersion});
writeFileSync('dist/index.html', injectUIBootstrap(readFileSync('dist/index.html', 'utf8'), frontendRuntime));
files['index.html'] = createHash('sha256').update(readFileSync('dist/index.html')).digest('hex');
writeFileSync('dist/build.json', JSON.stringify({ protocol: 'ksf-web-build-v1', sourceDigest, files, frontendRuntime }, null, 2) + '\n');
console.log(`Verified ${names.size} assets; ${included.size} runtime dependency license notices.`);
