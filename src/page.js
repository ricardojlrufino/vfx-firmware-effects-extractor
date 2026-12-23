import { extract } from './extract.js';
import { WrongModel } from './firmware.js';
import { MODELS, VERSION } from './models.js';
import { zip } from './zip.js';

const $ = (id) => document.getElementById(id);
const BLOCK_NAMES = {
  gate: 'Noise gate', pre: 'Pre', wah: 'Wah', drive: 'Drive', amp: 'Amp', eq: 'EQ', mod: 'Modulation', delay: 'Delay', reverb: 'Reverb',
};
const slug = (model) => model.toLowerCase().replace('-', '');

let model; // the pedal in the URL (#gp150, #gp180), undefined on the first screen
let file; // the last file given
let run = 0; // an extraction that was overtaken (another file, another pedal) is dropped

function show(panel) {
  for (const id of ['busy', 'error', 'result']) $(id).hidden = id !== panel;
}

function route() {
  model = MODELS.find((m) => location.hash === '#' + slug(m));
  $('choose').hidden = !!model;
  $('work').hidden = !model;
  run++;
  show();
  $('file').value = '';
  if (!model) return;
  $('title').textContent = model;
  $('thumb').src = `assets/${slug(model)}.webp`;
  $('expected').textContent = `${model} Firmware ${VERSION}.bin`;
}

async function process() {
  const mine = ++run;
  const pedal = model;
  $('busy-text').textContent = `Reading ${file.name}…`;
  show('busy');
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    await new Promise((resolve) => setTimeout(resolve, 30)); // let the spinner paint
    const { files, effects, cabinets, blocks } = extract(data, pedal);
    const blob = await zip(files);
    if (mine !== run) return;
    URL.revokeObjectURL($('link').href);
    $('link').href = URL.createObjectURL(blob);
    $('link').download = `${slug(pedal)}-effects-vfx.zip`;
    $('n-effects').textContent = effects;
    $('n-cabs').textContent = cabinets;
    $('n-size').textContent = `${(blob.size / 1e6).toFixed(1)} MB`;
    $('blocks').replaceChildren(...Object.keys(BLOCK_NAMES).filter((b) => blocks[b]).map((b) => {
      const li = document.createElement('li');
      const n = document.createElement('b');
      n.textContent = blocks[b];
      li.append(BLOCK_NAMES[b], n);
      return li;
    }));
    show('result');
  } catch (e) {
    if (mine !== run) return;
    $('error-text').textContent = e.message;
    $('switch').hidden = !(e instanceof WrongModel);
    if (e instanceof WrongModel) {
      $('switch').textContent = `Continue as ${e.model}`;
      $('switch').onclick = () => {
        history.replaceState(null, '', '#' + slug(e.model));
        route();
        process();
      };
    }
    show('error');
  }
}

function take(f) {
  if (!f) return;
  file = f;
  process();
}

$('file').onchange = () => {
  take($('file').files[0]);
  $('file').value = ''; // the same file can be chosen again
};
for (const type of ['dragenter', 'dragover']) {
  $('drop').addEventListener(type, (e) => {
    e.preventDefault();
    $('drop').classList.add('over');
  });
}
for (const type of ['dragleave', 'drop']) $('drop').addEventListener(type, () => $('drop').classList.remove('over'));
$('drop').addEventListener('drop', (e) => {
  e.preventDefault();
  take(e.dataTransfer.files[0]);
});
// a file dropped beside the area must not make the browser leave the page
for (const type of ['dragover', 'drop']) addEventListener(type, (e) => e.preventDefault());

addEventListener('hashchange', route);
route();
