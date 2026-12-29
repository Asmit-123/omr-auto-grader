"""Transport an already signed release using exact ZIP payloads shared by artifacts.

No signing keys are involved. Assembly succeeds only when every referenced byte
range and the complete output match the locally tested signed APK.
"""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import struct
from zipfile import ZipFile


def data_offset(handle, info):
    handle.seek(info.header_offset + 26)
    name, extra = struct.unpack('<HH', handle.read(4))
    return info.header_offset + 30 + name + extra


def digest_range(handle, start, length, output=None):
    handle.seek(start)
    digest = hashlib.sha256()
    while length:
        chunk = handle.read(min(length, 1024 * 1024))
        if not chunk:
            raise ValueError('Incomplete artifact')
        digest.update(chunk)
        if output:
            output.write(chunk)
        length -= len(chunk)
    return digest.hexdigest()


def create(full, core, pack, destination):
    parts, cursor, literal_bytes = [], 0, 0
    with ZipFile(full) as target, ZipFile(core) as c, ZipFile(pack) as p, Path(full).open('rb') as raw:
        def literal(start, end):
            nonlocal literal_bytes
            if end > start:
                if end - start > 1024 * 1024:
                    raise ValueError('Expected shared payload, not a large literal')
                raw.seek(start)
                parts.append({'literal': base64.b64encode(raw.read(end - start)).decode('ascii')})
                literal_bytes += end - start
        for info in sorted(target.infolist(), key=lambda i: i.header_offset):
            offset = data_offset(raw, info)
            literal(cursor, offset)
            source_name = info.filename.removeprefix('assets/')
            source = c if info.filename in c.namelist() else p if source_name in p.namelist() else None
            if source is None:
                literal(offset, offset + info.compress_size)
                cursor = offset + info.compress_size
                continue
            source_name = info.filename if source is c else source_name
            shared = source.getinfo(source_name)
            expected = digest_range(raw, offset, info.compress_size)
            actual = digest_range(source.fp, data_offset(source.fp, shared), shared.compress_size)
            if shared.compress_size != info.compress_size or actual != expected:
                literal(offset, offset + info.compress_size)
            else:
                parts.append({'source': 'core' if source is c else 'pack', 'entry': source_name,
                              'bytes': info.compress_size, 'sha256': expected})
            cursor = offset + info.compress_size
        literal(cursor, Path(full).stat().st_size)
    with Path(full).open('rb') as stream:
        sha = hashlib.file_digest(stream, 'sha256').hexdigest()
    recipe = {'format': 1, 'bytes': Path(full).stat().st_size, 'sha256': sha,
              'literal_bytes': literal_bytes, 'parts': parts}
    Path(destination).write_text(json.dumps(recipe, separators=(',', ':')) + '\n', encoding='utf8')
    return recipe


def assemble(recipe, core, pack, destination):
    recipe = json.loads(Path(recipe).read_text(encoding='utf8'))
    destination = Path(destination)
    if destination.resolve() in (Path(core).resolve(), Path(pack).resolve()):
        raise ValueError('Use a separate output file')
    with ZipFile(core) as c, ZipFile(pack) as p, destination.open('wb') as output:
        for part in recipe['parts']:
            if 'literal' in part:
                output.write(base64.b64decode(part['literal'], validate=True))
            else:
                source = {'core': c, 'pack': p}[part['source']]
                info = source.getinfo(part['entry'])
                if info.compress_size != part['bytes']:
                    raise ValueError('Shared payload size differs')
                actual = digest_range(source.fp, data_offset(source.fp, info), part['bytes'], output)
                if actual != part['sha256']:
                    raise ValueError('Shared compressed bytes differ')
    with destination.open('rb') as stream:
        sha = hashlib.file_digest(stream, 'sha256').hexdigest()
    if destination.stat().st_size != recipe['bytes'] or sha != recipe['sha256']:
        raise ValueError('Assembled APK differs from signed release')
    return sha


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('core', type=Path)
    parser.add_argument('pack', type=Path)
    parser.add_argument('recipe', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    print(assemble(args.recipe, args.core, args.pack, args.output))
