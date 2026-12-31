import { constants } from 'node:fs';
import { open, realpath } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { crc32, inflateSync } from 'node:zlib';
import { fail, requireAI, sha256 } from './schema.js';

export const maxImageBytes = 12 * 1024 * 1024;
const signature = Buffer.from('89504e470d0a1a0a', 'hex');
const invalid = () => fail('AI_OUTPUT_INVALID', '需要一张完整的 PNG 图片，最大 12 MiB、4096 × 4096。');

// Accept only a bounded, non-interlaced 8-bit RGB/RGBA PNG, never a path or arbitrary data URL.
export function decodeImage(encoded, limit = maxImageBytes) {
  if (typeof encoded !== 'string' || !encoded || encoded.length > 4 * Math.ceil(limit / 3)) throw invalid();
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > limit || bytes.toString('base64') !== encoded || !bytes.subarray(0, 8).equals(signature))
    throw invalid();
  let width,
    height,
    stride,
    ended = false;
  const blocks = [];
  let palette = false, afterData = false;
  for (let offset = 8, count = 0; offset < bytes.length; ) {
    if (ended || ++count > 4096 || offset + 12 > bytes.length) throw invalid();
    const size = bytes.readUInt32BE(offset),
      end = offset + 8 + size;
    if (end + 4 > bytes.length || crc32(bytes.subarray(offset + 4, end)) !== bytes.readUInt32BE(end))
      throw invalid();
    const name = bytes.toString('latin1', offset + 4, offset + 8);
    const data = bytes.subarray(offset + 8, end);
    if (blocks.length && name !== 'IDAT') afterData = true;
    if (count === 1) {
      if (
        name !== 'IHDR' ||
        size !== 13 ||
        data[8] !== 8 ||
        ![2, 6].includes(data[9]) ||
        data[10] ||
        data[11] ||
        data[12]
      )
        throw invalid();
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (!width || !height || width > 4096 || height > 4096) throw invalid();
      stride = width * (data[9] === 2 ? 3 : 4) + 1;
    } else if (name === 'PLTE') {
      if (palette || blocks.length || !size || size > 768 || size % 3) throw invalid();
      palette = true;
    } else if (name === 'IDAT') {
      if (afterData) throw invalid();
      blocks.push(data);
    } else if (name === 'IEND' && !size) ended = true;
    else if (['acTL', 'fcTL', 'fdAT'].includes(name) || !/^[a-z][A-Za-z][A-Z][A-Za-z]$/.test(name)) throw invalid();
    offset = end + 4;
  }
  if (!ended || !blocks.length) throw invalid();
  let raw;
  try {
    const compressed = Buffer.concat(blocks);
    const { buffer, engine } = inflateSync(compressed, { maxOutputLength: stride * height, info: true });
    if (engine.bytesWritten !== compressed.length) throw invalid();
    raw = buffer;
  } catch {
    throw invalid();
  }
  if (raw.length !== stride * height) throw invalid();
  for (let y = 0; y < height; y++) if (raw[y * stride] > 4) throw invalid();
  return {
    bytes,
    value: { mediaType: 'image/png', width, height, size: bytes.length, sha256: sha256(bytes) },
  };
}

export async function boundedFile(file, limit, offset = 0, expectedSize) {
  const fd = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await fd.stat();
    if (!stat.isFile() || !stat.size || stat.size > limit) throw invalid();
    if (expectedSize !== undefined && expectedSize !== stat.size) throw invalid();
    const bytes = Buffer.alloc(expectedSize === undefined ? stat.size : Math.min(chunkSize, stat.size - offset));
    let pos = 0;
    while (pos < bytes.length) {
      const { bytesRead } = await fd.read(bytes, pos, bytes.length - pos, offset + pos);
      if (!bytesRead) throw invalid();
      pos += bytesRead;
    }
    return bytes;
  } finally {
    await fd.close();
  }
}

// App Server can provide inline PNG or a transient path under the isolated CODEX_HOME.
// Capture bytes before destroying that home. Never expose its path in a receipt.
export async function captureImage(item, home, limit) {
  if (item.result) {
    if (typeof item.result !== 'string' || item.result.length > 4 * Math.ceil(limit / 3)) throw invalid();
    return item.result;
  }
  try {
    const root = join(await realpath(home), 'generated_images') + sep;
    if (typeof item.savedPath !== 'string' || !resolve(item.savedPath).endsWith('.png')) throw invalid();
    const file = await realpath(item.savedPath);
    if (!file.startsWith(root) || !file.endsWith('.png')) throw invalid();
    return (await boundedFile(file, limit)).toString('base64');
  } catch {
    throw invalid();
  }
}

export function imageSource(home,ref) {
  if(!/^[a-f0-9-]{36}$/.test(ref.id)) throw invalid();
  return ref.material ? join(home,'materials',ref.id+'.bin') : join(home,'results',ref.id+'.png');
}

export async function imageBytes(file, value) {
  try {
    const data = await boundedFile(file, maxImageBytes);
    requireAI(
      value?.mediaType === 'image/png' && value.size === data.length && value.sha256 === sha256(data),
      'AI_STORAGE_INVALID',
      '图片摘要异常。',
    );
    return data;
  } catch {
    throw fail('AI_STORAGE_INVALID', '图片文件缺失或校验失败，请核对原任务。');
  }
}


// Authenticate each IPC segment against the sealed result, without reading a
// multi-megabyte image in full on every request.
export const chunkSize = 384 * 1024;
export function imageDigests(bytes) {
  const digests = [];
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    digests.push(sha256(bytes.subarray(offset, offset + chunkSize)));
  }
  return digests;
}

export async function readImagePart(file, { value, imageChunks }, offset) {
  requireAI(
    Number.isSafeInteger(offset) && offset >= 0 && offset < value.size && offset % chunkSize === 0,
    'AI_REQUEST_INVALID',
    '图片读取位置无效。',
  );
  try {
    const bytes = await boundedFile(file, maxImageBytes, offset, value.size);
    if (imageChunks?.[offset / chunkSize] !== sha256(bytes)) throw invalid();
    return { offset, size: value.size, sha256: value.sha256, base64: bytes.toString('base64') };
  } catch {
    throw fail('AI_STORAGE_INVALID', '图片文件缺失或校验失败，请核对原任务。');
  }
}
