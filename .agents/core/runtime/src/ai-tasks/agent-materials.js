import { join, resolve, relative, isAbsolute, basename } from 'node:path';
import { lstat, readFile, realpath, copyFile, readdir, mkdir, rm } from 'node:fs/promises';
import { requireAI, exact, sha256, matchesSchema, parseOutputJSON } from './schema.js';
import { zipMembers } from '../platform/zip.js';
import { decodeImage, imageDigests } from './image.js';
import { atomicBytes, safeDirectory } from './store.js';

export function check(value, message = 'Agent 参数无效。') {
  requireAI(value, 'AI_REQUEST_INVALID', message);
}
export function fileName(value) {
  check(
    typeof value === 'string' && /^[^/\\:\x00-\x1f]{1,200}$/u.test(value) && !value.startsWith('.'),
    '需要独立文件名。',
  );
  return value;
}
export async function businessPath(base, name) {
  check(typeof name === 'string');
  const path = resolve(base, name),
    rel = relative(base, path);
  check(
    !rel.startsWith('..') &&
      !isAbsolute(rel) &&
      !rel.split(/[\\/]/).some((p) => ['.agents', '.git', '.codex', '.ssh'].includes(p.toLowerCase())),
    '路径超出业务工作区。',
  );
  check((await realpath(path)) === path, '不能使用符号链接。');
  return path;
}
export async function regular(path, limit = 32 * 1024 * 1024) {
  const st = await lstat(path);
  check(
    st.isFile() && st.nlink === 1 && st.size > 0 && st.size <= limit && (await realpath(path)) === path,
    '文件为空、过大或路径不安全。',
  );
  return st;
}
export async function stage(root, session, run, items, lookup, prefix = '') {
  check(Array.isArray(items));
  for (const dir of [run.inputDir, run.outDir]) await safeDirectory(root, dir);
  const materials = [];
  let bytes = 0,
    entries = 0;
  // A directory snapshot must never follow links or copy private subtrees.
  async function snapshotPath(source, dest) {
    check(++entries <= 2048, '快照文件数量超限。');
    if ((await lstat(source)).isDirectory()) {
      await mkdir(dest, { mode: 0o700 });
      for (const name of await readdir(source)) {
        const path = await businessPath(source, name);
        await snapshotPath(path, join(dest, name));
      }
    } else {
      const st = await regular(source);
      check((bytes += st.size) <= 128 * 1024 * 1024, '本次快照超出容量。');
      await copyFile(source, dest);
    }
  }
  for (const [index, item] of items.entries()) {
    exact(item, [
      'name',
      'path',
      'base64',
      'data',
      'url',
      'runId',
      'file',
      'optional',
      'snapshot',
      'sha256',
      'description',
      'image',
    ]);
    check(['path', 'base64', 'data', 'url', 'runId'].filter((k) => Object.hasOwn(item, k)).length === 1);
    for (const k of ['optional', 'snapshot', 'image']) if (item[k] !== undefined) check(typeof item[k] === 'boolean');
    const label = item.name ?? item.file ?? (item.path ? basename(item.path) : 'input');
    const dest = join(run.inputDir, prefix + index + '-' + fileName(label));
    const value = { name: label, optional: item.optional, description: item.description, image: item.image === true };
    try {
      if (item.url !== undefined) {
        check(run.network && typeof item.url === 'string' && /^https?:\/\//.test(item.url), '链接需要联网。');
        value.url = item.url;
      } else if (item.data !== undefined) value.data = item.data;
      else if (item.base64 !== undefined) {
        check(typeof item.base64 === 'string' && item.base64);
        const bytes = Buffer.from(item.base64, 'base64');
        check(bytes.length && bytes.toString('base64') === item.base64, '附件 Base64 为空或编码无效。');
        await atomicBytes(dest, bytes);
        value.path = dest;
      } else {
        const path =
          item.runId !== undefined ? await lookup(item.runId, item.file) : await businessPath(session.cwd, item.path);
        const snapshot = item.runId !== undefined || session.limited || item.snapshot;
        if (snapshot) await snapshotPath(path, dest);
        value.path = snapshot ? dest : path;
      }
      if (item.sha256 !== undefined) {
        await regular(value.path);
        check(sha256(await readFile(value.path)) === item.sha256, '材料版本已变化。');
        value.sha256 = item.sha256;
      }
      if (value.image) await regular(value.path);
      materials.push(value);
    } catch (e) {
      await rm(dest, { recursive: true, force: true });
      if (!item.optional) throw e;
      materials.push({ name: label, missing: true });
    }
  }
  return materials;
}

// Check the package and its actual document part, never extract archive paths.
function office(bytes, extension) {
  const [part, tag] = {
    xlsx: ['xl/workbook.xml', 'workbook'],
    docx: ['word/document.xml', 'document'],
    pptx: ['ppt/presentation.xml', 'presentation'],
  }[extension];
  const types = '[Content_Types].xml',
    rels = '_rels/.rels';
  const limits = { maxBytes: 32 * 1024 * 1024, verify: true };
  const parts = zipMembers(bytes, [types, rels, part], limits);
  check(parts.get(types).includes('/' + part) && parts.get(rels).includes(part));
  const xml = parts.get(part).toString('utf8');
  if (extension === 'xlsx') {
    const relationships = 'xl/_rels/workbook.xml.rels';
    const refs = zipMembers(bytes, [relationships], limits).get(relationships).toString('utf8');
    const id = /<(?:\w+:)?sheet\s[^>]*\br:id=["']([^"']+)["']/.exec(xml)?.[1];
    check(id);
    const link = refs.match(/<Relationship\s[^>]*>/g)?.find((s) => /\bId=["']([^"']+)["']/.exec(s)?.[1] === id);
    const target = /\bTarget=["'](?:\/xl\/)?(worksheets\/[^/"']+\.xml)["']/.exec(link)?.[1];
    check(target);
    const sheet = 'xl/' + target;
    check(/<(?:\w+:)?worksheet[\s>]/.test(zipMembers(bytes, [sheet], limits).get(sheet).toString('utf8')));
  }
  check(new RegExp('<(?:[\\w-]+:)?' + tag + '[\\s>]').test(xml) && new RegExp('</(?:[\\w-]+:)?' + tag + '>').test(xml));
}

export async function deliver(run, repairDir) {
  const files = [],
    missing = [],
    optionalMissing = [];
  for (const spec of run.output.files ?? []) {
    const supplement = repairDir && !run.files?.some((f) => f.name === spec.name);
    const path = join(supplement ? repairDir : run.outDir, spec.name);
    try {
      const { size } = await regular(path);
      const bytes = await readFile(path);
      check(size >= (spec.minBytes ?? 1) && size <= (spec.maxBytes ?? 32 * 1024 * 1024));
      if (spec.sha256) check(sha256(bytes) === spec.sha256);
      if (spec.schema || /\.json$/i.test(spec.name)) {
        const json = parseOutputJSON(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
        if (spec.schema) check(matchesSchema(json, spec.schema));
      }
      if (spec.width || spec.height || /\.png$/i.test(spec.name)) {
        decodeImage(bytes.toString('base64'));
        check(
          (!spec.width || spec.width === bytes.readUInt32BE(16)) &&
            (!spec.height || spec.height === bytes.readUInt32BE(20)),
        );
      }
      if (/\.pdf$/i.test(spec.name)) {
        const ref = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(bytes.subarray(-1024).toString('latin1'));
        check(bytes.toString('ascii', 0, 5) === '%PDF-' && ref);
        const offset = Number(ref[1]);
        check(
          offset > 0 &&
            offset < bytes.length &&
            /^(xref\b|\d+\s+\d+\s+obj\b)/.test(bytes.toString('latin1', offset, offset + 64)),
        );
      }
      const ext = /\.(xlsx|docx|pptx)$/i.exec(spec.name)?.[1];
      if (ext) office(bytes, ext.toLowerCase());
      const hash = sha256(bytes),
        accepted = run.files?.find((f) => f.name === spec.name);
      if (accepted) check(accepted.sha256 === hash);
      if (supplement) await atomicBytes(join(run.outDir, spec.name), bytes);
      files.push({ name: spec.name, purpose: spec.purpose, size, sha256: hash, chunks: imageDigests(bytes) });
    } catch {
      (spec.optional ? optionalMissing : missing).push(spec.name);
    }
  }
  return { files, missing, optionalMissing };
}
