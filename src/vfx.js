// The VFX formats (spec of tonefx-vfx-effects-sdk): the container a device receives and the .vfx file that carries it.

const BLOCKS = ['gate', 'pre', 'wah', 'drive', 'amp', 'eq', 'mod', 'delay', 'reverb'];
const HEADER = 64;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});

export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function ascii(out, at, value, limit) {
  if (!/^[ -~]+$/.test(value) || value.length > limit) throw new Error(`"${value}": expected 1 to ${limit} ASCII characters.`);
  for (let i = 0; i < value.length; i++) out[at + i] = value.charCodeAt(i);
}

// header (64 bytes) + record, padded to a multiple of 4
export function container({ target, abi, block, id, name, record }) {
  const out = new Uint8Array(HEADER + ((record.length + 3) & ~3));
  const v = new DataView(out.buffer);
  out.set([0x56, 0x46, 0x58, 0]); // "VFX\0"
  v.setUint16(4, 5, true); // version
  v.setUint16(6, HEADER, true);
  v.setUint32(8, out.length, true);
  ascii(out, 16, target, 16);
  v.setUint16(32, abi, true);
  out[34] = BLOCKS.indexOf(block);
  v.setUint32(36, id, true);
  ascii(out, 40, name, 23);
  out.set(record, HEADER);
  v.setUint32(12, crc32(out), true); // over the whole, with this field zero
  return out;
}

function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// one effect of the firmware -> the .vfx document with its build for the target gp150
export function vfxDocument(effect) {
  const id = '0x' + effect.id.toString(16).toUpperCase().padStart(8, '0');
  const binary = container({ target: 'gp150', abi: 1, block: effect.block, id: effect.id, name: effect.name, record: effect.raw });
  const build = { target: 'gp150', abi: 1, cost: effect.cost };
  // f1, f2 and f3 belong to the target (the pedal's display format and tempo sync), so they go in its item
  if (effect.params.length) {
    build.params = Object.fromEntries(effect.params.map((p) => [p.name, { f1: p.f1, f2: p.f2, f3: p.f3 }]));
  }
  build.binary = { encoding: 'base64', data: base64(binary) };
  return {
    format: 'vfx',
    version: 1,
    name: effect.name,
    category: effect.category,
    block: effect.block,
    id,
    params: effect.params.map((p, i) => ({
      name: p.name, min: p.min, max: p.max, step: p.step, default: p.default, ...(p.idx === i ? {} : { idx: p.idx }),
    })),
    builds: [build],
  };
}
