// The GP-150 / GP-180 firmware file (HTFW container), its effect library (section d) and its cabinet bank (section e).

import { lzo1xDecompress } from './lzo.js';
import { MODELS, VERSION } from './models.js';

const latin1 = new TextDecoder('latin1');
const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);

function text(bytes) {
  const end = bytes.indexOf(0);
  return latin1.decode(end < 0 ? bytes : bytes.subarray(0, end));
}

// a firmware of one of MODELS that is not the pedal that was asked for
export class WrongModel extends Error {
  constructor(model, expected) {
    super(`This is a ${model} firmware, not a ${expected} one.`);
    this.model = model;
  }
}

// -> { model, section(tag) }; expected: the model the file must be of (any of MODELS when not given)
export function openFirmware(file, expected) {
  if (latin1.decode(file.subarray(0, 4)) !== 'HTFW') throw new Error('This is not a Valeton firmware file (no HTFW header).');
  const v = view(file);
  const model = text(file.subarray(0x0c, 0x1c));
  const version = `V${file[0x1d]}.${file[0x1e]}.${file[0x1f]}`;
  if (!MODELS.includes(model) || version !== VERSION) {
    throw new Error(`This is the ${model} ${version} firmware. Only ${MODELS.join(' and ')} ${VERSION} are supported.`);
  }
  if (expected && model !== expected) throw new WrongModel(model, expected);

  const size = v.getUint32(0x24, true);
  const sections = new Map();
  let o = 0x38;
  for (; o + 16 <= file.length && file[o + 3] >= 0x61 && file[o + 3] <= 0x7a; o += 16) {
    sections.set(String.fromCharCode(file[o + 3]), { at: v.getUint32(o + 8, true), length: v.getUint32(o + 12, true) });
  }
  const packed = file.length - size < o;
  const body = packed ? lzo1xDecompress(file.subarray(o + 4), v.getUint32(o, true)) : file.subarray(file.length - size);
  if (body.length !== size) throw new Error('The payload size does not match the header: the file is damaged.');

  return {
    model,
    section(tag) {
      const s = sections.get(tag);
      if (!s) throw new Error(`The firmware has no section ${tag}.`);
      return body.subarray(s.at, s.at + s.length);
    },
  };
}

// The menus of the library that are blocks of a VFX (NS, CAB and VOL are engines of the pedal's own).
export const BLOCK_OF_MENU = { 0: 'pre', 1: 'wah', 2: 'drive', 4: 'amp', 5: 'gate', 7: 'eq', 8: 'mod', 9: 'delay', 10: 'reverb' };

const ENTRY_MAGIC = 0xffaa55aa;

// a f32 as the shortest decimal that gives it back
function f32(x) {
  for (let digits = 1; digits < 9; digits++) {
    const short = Number(x.toPrecision(digits));
    if (Math.fround(short) === x) return short;
  }
  return x;
}

function readEntry(raw) {
  const v = view(raw);
  if (v.getUint32(0x24, true) !== ENTRY_MAGIC || v.getUint32(0x10, true) !== 0x34) throw new Error('Invalid effect entry in the firmware library.');
  const str = (at) => text(raw.subarray(at));
  const paramsAt = v.getUint32(0x48, true);
  const params = Array.from({ length: v.getUint16(0x46, true) }, (_, i) => {
    const p = paramsAt + 24 * i;
    return {
      name: str(v.getUint32(p, true)),
      min: f32(v.getFloat32(p + 4, true)),
      max: f32(v.getFloat32(p + 8, true)),
      step: f32(v.getFloat32(p + 12, true)),
      default: f32(v.getFloat32(p + 16, true)),
      idx: raw[p + 20],
      f1: raw[p + 21],
      f2: raw[p + 22],
      f3: raw[p + 23],
    };
  });
  return {
    id: v.getUint32(0x34, true),
    name: str(v.getUint32(0x38, true)),
    category: str(v.getUint32(0x3c, true)),
    cost: v.getUint16(0x44, true),
    params,
    raw, // the whole entry: the record of the gp150 target, as it is in the firmware
  };
}

// -> [{ menu, position, block, ...entry }] in the order the pedal lists them, without the empty "None" slots
export function effects(firmware) {
  const lib = firmware.section('d');
  const v = view(lib);
  const out = [];
  for (let menu = 0; menu < v.getUint32(0x14, true); menu++) {
    const block = BLOCK_OF_MENU[menu];
    if (!block) continue;
    const list = v.getUint32(0x18 + 4 * menu, true);
    for (let position = 0; position < v.getUint32(list, true); position++) {
      const at = v.getUint32(list + 4 + 4 * position, true);
      const entry = readEntry(lib.subarray(at, at + v.getUint32(at + 4, true)));
      if (entry.name !== 'None') out.push({ menu, position, block, ...entry });
    }
  }
  return out;
}

const TABLE = 0x58;
const RECORD = 0x48;
const DATA = 0x1000;
const SLOT = 0x2000;

// -> [{ number, id, name, category, samples }]: the factory's cabinets, 2048 samples of 24 bits in int32
export function cabinets(firmware) {
  const bank = firmware.section('e');
  const v = view(bank);
  const gbk = new TextDecoder('gbk'); // the categories: 12” (inches)
  const out = [];
  for (let k = 1; k < 64; k++) {
    const at = TABLE + (k - 1) * RECORD;
    if (at + RECORD > DATA) break;
    const name = text(bank.subarray(at + 8, at + 24));
    if (v.getUint16(at, true) !== k || !name || name.startsWith('User IR')) break;
    const category = bank.subarray(at + 24, at + 34);
    const end = category.indexOf(0);
    out.push({
      number: k,
      id: v.getUint32(TABLE + RECORD * (k - 1) + 4, true),
      name,
      category: gbk.decode(end < 0 ? category : category.subarray(0, end)).trim(),
      samples: Int32Array.from({ length: SLOT / 4 }, (_, i) => v.getInt32(DATA + k * SLOT + 4 * i, true)),
    });
  }
  return out;
}
