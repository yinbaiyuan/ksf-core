import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { decodeImage, maxImageBytes } from '../ai-tasks/image.js';
import { safeDirectory, atomicBytes } from '../ai-tasks/store.js';
import { assert, problem } from './workbench-common.js';

// Only inline image bytes. A client can never supply a file name, URL or task ID.
export async function localImage(root, input) {
  const images = Array.isArray(input) ? input : [input];
  if (!images.length) return;
  assert(images.length === 1 && typeof images[0] === 'string', 'single_reference', '每次仅支持一张参考图。');
  const uri = images[0];
  assert(/^data:image\/(png|jpeg);base64,/.test(uri), 'invalid_image', '仅接收内嵌 PNG 或 JPEG。');
  const raw = uri.slice(uri.indexOf(',') + 1);
  const bytes = Buffer.from(raw, 'base64');
  assert(bytes.length && bytes.toString('base64') === raw, 'invalid_image', '无效图片。');
  const dir = join(root, '.agents', 'user-data', 'ai', 'results');
  await safeDirectory(root, dir);
  const id = randomUUID(),
    path = join(dir, id + '.png'),
    source = join(dir, id + '.jpg');
  const dispose = () => rm(path, { force: true });
  try {
    let png = bytes;
    // RedInk may label its compressed JPEG as image/png. Check the actual bytes.
    if (bytes.readUIntBE(0, 3) === 0xffd8ff && process.platform === 'darwin') {
      await atomicBytes(source, bytes);
      await promisify(execFile)(
        '/usr/bin/sips',
        ['-Z', '2048', '-s', 'format', 'png', source, '--out', path],
        { timeout: 10000 },
      );
      assert((await stat(path)).size <= maxImageBytes, 'invalid_image', '图片过大。');
      png = await readFile(path);
    }
    const { value } = decodeImage(png.toString('base64'));
    await atomicBytes(path, png);
    return { reference: { id, value }, dispose };
  } catch {
    await dispose();
    throw problem('invalid_image', '参考图无法读取，请使用标准 RGB PNG 或本机支持的 JPEG。');
  } finally {
    await rm(source, { force: true });
  }
}
