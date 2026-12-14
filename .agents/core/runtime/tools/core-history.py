"""Archive retired macOS KSF Core trees. Python 3.14+, macOS bsdtar.

Each index describes a byte-exact tar stream. Blocks are immutable Zstandard
frames named by the SHA-256 of their uncompressed contents. No database,
online sources or running KSF instance are required to reconstruct a tar.
"""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile
from compression import zstd

RUNTIME = Path('.agents/runtime-data')
BACKUPS = RUNTIME / 'system/backups'
HISTORY = RUNTIME / 'core-history'
ID = re.compile(r'[0-9]{13}-[a-f0-9-]{36}')
SHA = re.compile(r'[0-9a-f]{64}')


def require(ok, reason):
    if not ok:
        raise RuntimeError(str(reason))


def regular(path):
    require(path.resolve() == path.absolute() and stat.S_ISREG(path.lstat().st_mode), path)
    return path.read_bytes()


def eligible(folder):
    if not ID.fullmatch(folder.name) or folder.parent != BACKUPS:
        return False
    if folder.resolve() != folder.absolute() or not (folder / 'old-core').is_dir():
        return False
    if (folder / 'old-core').is_symlink() or (folder / 'keep').exists():
        return False
    try:
        receipt = json.loads(regular(folder / 'retention.json'))
        meta = json.loads(regular(folder / 'meta.json'))
        return (receipt.get('schemaVersion') == 1 and receipt.get('rollbackRetired') is True
                and receipt.get('reason') == 'superseded-official-rollback'
                and meta.get('operation') in ('update', 'rollback')
                and regular(folder / 'committed').decode().strip() == folder.name)
    except (OSError, ValueError, RuntimeError, AttributeError):
        return False


def idle():
    for path in ['system/transaction', 'service/deployment.json', 'assistant-migration/active.lock']:
        require(not os.path.lexists(RUNTIME / path), 'Active operation: ' + path)


def put(path, content):
    require(path.parent.resolve() == path.parent.absolute(), path)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        temp = Path(f.name)
        try:
            f.write(content)
            f.flush()
            os.fsync(f.fileno())
            try:
                os.link(temp, path)
            except FileExistsError:
                require(regular(path) == content, 'Conflicting file: ' + str(path))
        finally:
            temp.unlink(missing_ok=True)


def block(base, key):
    require(SHA.fullmatch(key), 'Invalid block ID')
    return base / 'blocks' / key[:2] / (key + '.zst')


def pack(raw, base):
    # Split before large file payloads so different paths/mtimes can share
    # contents. Preserve every tar header, padding byte and extended attribute.
    pieces = []
    h = hashlib.sha256()
    def emit(data):
        if not data:
            return
        key = hashlib.sha256(data).hexdigest()
        h.update(data)
        path = block(base, key)
        if not path.exists():
            path.parent.mkdir(mode=0o700, exist_ok=True)
            put(path, zstd.compress(data, level=3))
        pieces.append(key)
    buf = bytearray()
    with raw.open('rb') as src:
        while header := src.read(512):
            require(len(header) == 512, 'Short tar header')
            buf.extend(header)
            size = int(header[124:136].strip(b' \0') or b'0', 8)
            padded = (size + 511) & ~511
            if padded >= 65536:
                emit(bytes(buf))
                buf.clear()
                while padded:
                    part = src.read(min(padded, 8 << 20))
                    require(part, 'Short tar data')
                    emit(part)
                    padded -= len(part)
            else:
                buf.extend(src.read(padded))
                if len(buf) >= 2 << 20:
                    emit(bytes(buf))
                    buf.clear()
    emit(bytes(buf))
    return dict(format=1, sha256=h.hexdigest(), size=raw.stat().st_size, blocks=pieces)


def replay(base, name, out=None):
    require(ID.fullmatch(name), 'Invalid version')
    rec = json.loads(regular(base / (name + '.json')))
    require(rec['format'] == 1 and rec['id'] == name, 'Wrong index')
    h = hashlib.sha256()
    length = 0
    for key in rec['blocks']:
        data = zstd.decompress(regular(block(base, key)))
        require(hashlib.sha256(data).hexdigest() == key, 'Damaged block ' + key)
        length += len(data)
        h.update(data)
        if out is not None:
            out.write(data)
    require(length == rec['size'] and h.hexdigest() == rec['sha256'], 'Damaged tar stream')
    return rec


def tar(folder, dest):
    env = {k: v for k, v in os.environ.items() if k not in ('COPYFILE_DISABLE','COPY_EXTENDED_ATTRIBUTES_DISABLE','TAR_OPTIONS')}
    subprocess.run(['/usr/bin/tar', '-cf', str(dest), 'old-core'], cwd=folder, env=env, check=True)
    with dest.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def archive(folder, release, automatic=False):
    require(sys.platform == 'darwin', 'Creation requires macOS bsdtar')
    idle()
    require(eligible(folder), folder)
    key = folder.name
    index = HISTORY / (key + '.json')
    source = folder / 'old-core'
    with tempfile.TemporaryDirectory(prefix='ksf-history-') as tmp:
        raw = Path(tmp) / 'current.tar'
        if not index.exists():
            digest = tar(folder, raw)
            record = pack(raw, HISTORY)
            require(record['sha256'] == digest, 'Tar checksum mismatch')
            record.update(id=key, meta=json.loads(regular(folder / 'meta.json')))
            # Never adopt an existing manual save into automatic rotation.
            if automatic:
                record['automatic'] = True
            put(index, (json.dumps(record, sort_keys=True) + '\n').encode())
            raw.unlink()
        record = replay(HISTORY, key)
        print(key, 'verified', record['size'], record['sha256'], flush=True)
        if not release:
            return
        idle()
        require(eligible(folder), folder)
        # Claim only this retired payload. A fresh tar comparison after moving
        # protects against edits during the first pass and partial archives.
        hold = folder / '.history-compare'
        hold.mkdir(mode=0o700)
        target = hold / 'old-core'
        source.rename(target)
        try:
            require(tar(hold, raw) == record['sha256'], 'Source changed, preserving tree')
            idle()
            require(not os.path.lexists(source) and not (folder / 'keep').exists(), folder)
            put(folder / 'archive.json', (json.dumps(dict(id=key, sha256=record['sha256'],
                index=str(index))) + '\n').encode())
            os.sync()
        except BaseException:
            if not os.path.lexists(source):
                target.rename(source)
                hold.rmdir()
            raise
        shutil.rmtree(target)
        hold.rmdir()
        print(key, 'archived', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['list','save','compact','verify','export'])
    parser.add_argument('id', nargs='?')
    parser.add_argument('destination', type=Path, nargs='?')
    parser.add_argument('--base', type=Path, default=HISTORY)
    parser.add_argument('--automatic', action='store_true')
    args = parser.parse_args()
    if args.action == 'list':
        for d in sorted(BACKUPS.iterdir()):
            if eligible(d):
                print(d.name)
        return
    require(args.id and ID.fullmatch(args.id), 'Specify one backup ID')
    if args.action == 'verify':
        print(replay(args.base, args.id)['sha256'])
    elif args.action == 'export':
        with args.destination.open('xb') as f:
            try:
                print(replay(args.base, args.id, f)['sha256'])
            except BaseException:
                args.destination.unlink()
                raise
    else:
        require(args.base == HISTORY, 'Custom base is read-only')
        require(HISTORY.resolve() == HISTORY.absolute(), 'Invalid store')
        HISTORY.mkdir(mode=0o700, exist_ok=True)
        (HISTORY / 'blocks').mkdir(mode=0o700, exist_ok=True)
        require((HISTORY / 'blocks').resolve() == (HISTORY / 'blocks').absolute(), HISTORY)
        with (BACKUPS / args.id / 'committed').open('rb') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            # Serialize new block references with workbench reclamation.
            guard = HISTORY / '.write.lock'
            with guard.open('xb'):
                try:
                    archive(BACKUPS / args.id, args.action == 'compact', args.automatic and args.action == 'compact')
                finally:
                    guard.unlink()


if __name__ == '__main__':
    os.umask(0o077)
    main()
