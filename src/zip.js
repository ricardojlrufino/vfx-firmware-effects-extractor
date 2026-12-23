// A zip with deflated entries (CompressionStream: every current browser, and Node).

import { crc32 } from './vfx.js';

async function deflate(data) {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function record(fields) {
  const out = new Uint8Array(fields.reduce((n, [size]) => n + size, 0));
  const v = new DataView(out.buffer);
  let at = 0;
  for (const [size, value] of fields) {
    if (size === 2) v.setUint16(at, value, true);
    else v.setUint32(at, value, true);
    at += size;
  }
  return out;
}

// files: [{ name (ASCII), data: Uint8Array }] -> Blob. The date is fixed, so the same firmware gives the same zip.
export async function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of files) {
    const bytes = new TextEncoder().encode(name);
    const packed = await deflate(data);
    const common = [
      [2, 20], [2, 0x800], [2, 8], [2, 0], [2, 0x21], // version, UTF-8, deflate, 00:00, 1980-01-01
      [4, crc32(data)], [4, packed.length], [4, data.length], [2, bytes.length], [2, 0],
    ];
    const local = record([[4, 0x04034b50], ...common]);
    central.push(record([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), bytes);
    parts.push(local, bytes, packed);
    offset += local.length + bytes.length + packed.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0);
  const end = record([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]]);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}
