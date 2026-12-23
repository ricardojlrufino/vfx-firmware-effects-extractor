// firmware file -> the files of the zip:
//   vfx/<menu>_<position>.vfx    the factory effects, VFX files with the build for the target gp150
//   factory/cabs.tsv, *.wav      the factory cabinets (IRs, not VFX)

import { openFirmware, effects, cabinets } from './firmware.js';
import { vfxDocument } from './vfx.js';
import { wav24 } from './wav.js';

const two = (n) => String(n).padStart(2, '0');

export function extract(file, model) {
  const firmware = openFirmware(file, model);
  const text = (s) => new TextEncoder().encode(s);
  const list = effects(firmware);
  const blocks = {};
  for (const e of list) blocks[e.block] = (blocks[e.block] || 0) + 1;
  const fx = list.map((e) => ({
    name: `vfx/${two(e.menu)}_${two(e.position)}.vfx`,
    data: text(JSON.stringify(vfxDocument(e), null, 1)),
  }));
  const lines = ['# numero\tid\tnome\tcategoria\tarquivo'];
  const irs = cabinets(firmware).map((c) => {
    const fileName = `${two(c.number)}-${c.name.replaceAll('/', '_')}.wav`;
    lines.push(`${c.number}\t0x${c.id.toString(16).padStart(8, '0')}\t${c.name}\t${c.category}\t${fileName}`);
    return { name: `factory/${fileName}`, data: wav24(c.samples) };
  });
  return {
    model: firmware.model,
    blocks,
    files: [...fx, ...irs, { name: 'factory/cabs.tsv', data: text(lines.join('\n') + '\n') }],
    effects: fx.length,
    cabinets: irs.length,
  };
}
