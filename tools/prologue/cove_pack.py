# Chrono-Rift prologue cove: pack tools/prologue/out/* into one scrambled file for the game.
# Licence note: BlenderKit assets (royalty-free and CC0 alike) may only ship inside a game in a form
# players cannot easily open or separate, so nothing ships as a plain .glb / image: the game fetches
# public/assets/world/cove.crpk and unscrambles it in memory (mmo_cove.js, crpkOpen()).
#
# Format: 'CRPK' | u32 version=1 | u32 seed | u32 bodyLen | body XOR keystream(seed)
#   body = u32 indexLen | index JSON {name: [offset, length, mime]} | blobs
# Keystream: xorshift32 from seed, one 32-bit word per 4 bytes (little-endian).
import io, json, os, struct, sys, random
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
DST = os.path.join(HERE, '..', '..', 'public', 'assets', 'world', 'cove.crpk')


def webp(path, q=82, size=None, lossless=False):
    im = Image.open(path)
    im = im.convert('RGBA' if im.mode in ('RGBA', 'LA') else 'RGB')
    if size and im.size != size:
        im = im.resize(size, Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, lossless=lossless); return b.getvalue()


def water_normal(n=512, seed=3):
    # tileable wave field: random-phase spectrum ~ k^-3 (directional, mostly toward the shore), then normals
    rng = np.random.default_rng(seed)
    ky, kx = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n, indexing='ij')
    k = np.hypot(kx, ky); k[0, 0] = 1
    ang = np.arctan2(ky, kx)
    amp = k ** -2.6 * (0.35 + 0.65 * np.cos(ang - 1.3) ** 2) * (k > 2) * np.exp(-(k / 90) ** 2)
    spec = amp * np.exp(2j * np.pi * rng.random((n, n)))
    h = np.real(np.fft.ifft2(spec)); h /= np.abs(h).max()
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 6.0
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 6.0
    nz = np.ones_like(h)
    L = np.sqrt(gx * gx + gy * gy + nz * nz)
    rgb = np.stack([(-gx / L) * 0.5 + 0.5, (-gy / L) * 0.5 + 0.5, (nz / L) * 0.5 + 0.5], -1)
    im = Image.fromarray((rgb * 255).astype(np.uint8), 'RGB')
    b = io.BytesIO(); im.save(b, 'WEBP', quality=90, method=6); return b.getvalue()


def xorshift_stream(seed, nwords):
    out = np.empty(nwords, dtype=np.uint32)
    x = seed & 0xFFFFFFFF
    for i in range(nwords):          # small enough (a few MB) to run in pure Python
        x ^= (x << 13) & 0xFFFFFFFF; x ^= x >> 17; x ^= (x << 5) & 0xFFFFFFFF
        out[i] = x
    return out


def main():
    files = {}
    files['props.glb'] = (open(os.path.join(OUT, 'props.glb'), 'rb').read(), 'model/gltf-binary')
    rift_glb = os.path.join(OUT, 'rift_vfx.glb')
    if os.path.exists(rift_glb):
        files['rift_vfx.glb'] = (open(rift_glb, 'rb').read(), 'model/gltf-binary')
    files['terrain.bin'] = (open(os.path.join(OUT, 'terrain.bin'), 'rb').read(), 'application/octet-stream')
    files['meta.json'] = (open(os.path.join(OUT, 'meta.json'), 'rb').read(), 'application/json')
    files['sky.webp'] = (webp(os.path.join(OUT, 'sky.png'), 84, (2048, 1024)), 'image/webp')
    files['water_n.webp'] = (water_normal(), 'image/webp')
    for fn in sorted(os.listdir(os.path.join(OUT, 'tex'))):
        key = os.path.splitext(fn)[0]
        q = 88 if 'normal' in key else 80
        sz = None if key.startswith('rift_crack_') else (1024, 1024)
        files['tex/%s.webp' % key] = (webp(os.path.join(OUT, 'tex', fn), q, sz), 'image/webp')
    index, blobs, off = {}, [], 0
    for name, (data, mime) in files.items():
        index[name] = [off, len(data), mime]; blobs.append(data); off += len(data)
        off += (-off) % 4; blobs.append(b'\0' * ((-len(data)) % 4))
    ij = json.dumps(index, separators=(',', ':')).encode()
    ij += b' ' * ((-len(ij)) % 4)
    body = struct.pack('<I', len(ij)) + ij + b''.join(blobs)
    body += b'\0' * ((-len(body)) % 4)
    # blob offsets are relative to the start of the blob area
    seed = random.randint(1, 0xFFFFFFFE)
    words = np.frombuffer(body, dtype='<u4') ^ xorshift_stream(seed, len(body) // 4)
    os.makedirs(os.path.dirname(DST), exist_ok=True)
    with open(DST, 'wb') as f:
        f.write(b'CRPK' + struct.pack('<3I', 1, seed, len(body)) + words.astype('<u4').tobytes())
    tot = os.path.getsize(DST)
    for n, (d, m) in files.items():
        print('%-22s %8.1f KB' % (n, len(d) / 1024))
    print('cove.crpk %.2f MB -> %s' % (tot / 1048576, os.path.normpath(DST)))


if __name__ == '__main__':
    main()
