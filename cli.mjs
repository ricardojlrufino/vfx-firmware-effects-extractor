#!/usr/bin/env node
// The same extraction without a browser:  node cli.mjs FIRMWARE.bin OUT.zip
import { readFile, writeFile } from 'node:fs/promises';
import { extract } from './src/extract.js';
import { zip } from './src/zip.js';

const [firmware, out] = process.argv.slice(2);
if (!out) {
  console.error('usage: node cli.mjs FIRMWARE.bin OUT.zip');
  process.exit(2);
}
try {
  const { model, files, effects, cabinets } = extract(new Uint8Array(await readFile(firmware)));
  await writeFile(out, new Uint8Array(await (await zip(files)).arrayBuffer()));
  console.log(`${model}: ${effects} effects, ${cabinets} cabinets -> ${out}`);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
