# VFX Firmware Effects Extractor

Extracts the factory effects of the **Valeton GP-150 and GP-180** (firmware **V1.1.1**) as `.vfx` files (target `gp150`),
entirely in the browser. The firmware is not uploaded anywhere. No dependencies, no build step.

## Usage

Online: **https://ricardojlrufino.github.io/vfx-firmware-effects-extractor/**

Locally, from the repository folder:

```sh
python3 -m http.server 8000      # open http://localhost:8000/
```

Or on the command line (Node 18 or newer):

```sh
node cli.mjs "GP-180 Firmware V1.1.1.bin" effects.zip
```

## What is in the zip

| Path | Contents |
|---|---|
| `vfx/<menu>_<position>.vfx` | 160 effects (PRE, WAH, DST, AMP, NR, EQ, MOD, DLY, RVB) |
| `factory/*.wav`, `factory/cabs.tsv` | 35 cabinets: 48 kHz, 24-bit, 2048-sample IRs (not VFX) |

The record inside each container is the effect's entry in the firmware library, byte for byte: nothing is recompiled or
translated. Effects keep their factory names and IDs. NS, CAB and VOL are engines of the pedal itself and do not become VFX.
The V1.1.1 effect library and cabinet bank are identical on both pedals, so both give the same files.

## Installation limits

- The 160 effects add up to 233 VFX slots; there are 150. They do not all fit at once.
- One of them is over the 32000 bytes per container that the `gp150` target accepts.
- Installing these files on a pedal has not been tested.

## Tests

```sh
GP150_FIRMWARE="path/GP-150 Firmware V1.1.1.bin" GP180_FIRMWARE="path/GP-180 Firmware V1.1.1.bin" node --test
```

The pedal illustrations in `assets/` are generic, AI-generated drawings, not product photos.

Unofficial tool, not affiliated with Valeton. The firmware and the extracted effects belong to Valeton: do not add them
to this repository.

## License

[GPL-3.0-or-later](LICENSE). It covers the code of this tool only, not the firmware or the effects you extract with it.
