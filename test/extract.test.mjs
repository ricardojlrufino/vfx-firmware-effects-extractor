// GP150_FIRMWARE=gp150.bin GP180_FIRMWARE=gp180.bin node --test      (the firmwares are not in the repository)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { extract } from '../src/extract.js';
import { WrongModel } from '../src/firmware.js';
import { MODELS } from '../src/models.js';
import { crc32 } from '../src/vfx.js';
import { lzo1xDecompress } from '../src/lzo.js';

const paths = { 'GP-150': process.env.GP150_FIRMWARE, 'GP-180': process.env.GP180_FIRMWARE };
const load = async (model) => new Uint8Array(await readFile(paths[model]));

test('lzo1x: literals and the end mark', () => {
  assert.deepEqual(lzo1xDecompress(Uint8Array.of(20, 1, 2, 3, 0x11, 0, 0), 3), Uint8Array.of(1, 2, 3));
});

test('a file that is not a firmware is refused', () => {
  assert.throws(() => extract(new Uint8Array(100)), /HTFW/);
});

for (const model of MODELS) {
  test(`every effect of ${model} V1.1.1 comes out as a consistent VFX file`, { skip: !paths[model] }, async () => {
    const { files, effects, cabinets, ...result } = extract(await load(model), model);
    assert.equal(result.model, model);
    assert.equal(effects, 160);
    assert.equal(cabinets, 35);
    for (const file of files.filter((f) => f.name.endsWith('.vfx'))) {
      const doc = JSON.parse(new TextDecoder().decode(file.data));
      const bin = Uint8Array.from(Buffer.from(doc.builds[0].binary.data, 'base64'));
      const v = new DataView(bin.buffer);
      assert.equal(v.getUint32(8, true), bin.length, file.name);
      const crc = v.getUint32(12, true);
      v.setUint32(12, 0, true);
      assert.equal(crc32(bin), crc, file.name);
      assert.equal(v.getUint32(36, true), Number(doc.id), file.name);
      assert.equal(v.getUint32(64 + 4, true), bin.length - 64, `${file.name}: size of the entry`);
    }
  });
}

test('both pedals give the same files', { skip: !(paths['GP-150'] && paths['GP-180']) }, async () => {
  assert.deepEqual(extract(await load('GP-180')).files, extract(await load('GP-150')).files);
});

test('the firmware of the other pedal is reported', { skip: !paths['GP-180'] }, async () => {
  const data = await load('GP-180');
  assert.throws(() => extract(data, 'GP-150'), (e) => e instanceof WrongModel && e.model === 'GP-180');
});
