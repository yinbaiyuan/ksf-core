/** Build resource embedding; raw fixed adapter sources remain the editable originals. */
import fs from 'node:fs';import {fileURLToPath} from 'node:url';import path from 'node:path';
const root=fileURLToPath(new URL('../native/',import.meta.url));
const catalog=JSON.parse(fs.readFileSync(path.join(root,'catalog.json'),'utf8'));
const source=['core.js','objects.js','perspectives.js','organization.js','dispatch.js'].map(name=>fs.readFileSync(path.join(root,name),'utf8')).join('\n');
const bytes='export const catalog='+JSON.stringify(catalog)+';\nexport const source='+JSON.stringify(source)+';\n';
fs.writeFileSync(path.join(root,'assets.mjs'),bytes);
