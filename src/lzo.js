// LZO1X decompression (the GP-150 V1.1.1 firmware payload is packed with miniLZO's lzo1x_1_compress).

export function lzo1xDecompress(src, outLength) {
  const out = new Uint8Array(outLength);
  let i = 0;
  let o = 0;
  let state = 0; // literals that followed the last match (4: a long literal run)

  const literals = (n) => {
    if (i + n > src.length || o + n > outLength) throw new Error('lzo1x: data out of range');
    out.set(src.subarray(i, i + n), o);
    i += n;
    o += n;
  };
  const length = (n, base) => {
    if (n) return n;
    while (src[i] === 0) {
      n += 255;
      i++;
    }
    return n + base + src[i++];
  };

  if (src[0] > 17) {
    i = 1;
    const n = src[0] - 17;
    literals(n);
    state = Math.min(n, 4);
  }
  for (;;) {
    if (i >= src.length) throw new Error('lzo1x: the stream has no end');
    const t = src[i++];
    let distance;
    let n;
    let next;
    if (t < 16) {
      if (state === 0) {
        literals(length(t, 15) + 3);
        state = 4;
        continue;
      }
      distance = (t >> 2) + (src[i++] << 2) + (state === 4 ? 2049 : 1);
      n = state === 4 ? 3 : 2;
      next = t & 3;
    } else if (t >= 64) {
      distance = ((t >> 2) & 7) + (src[i++] << 3) + 1;
      n = (t >> 5) + 1;
      next = t & 3;
    } else {
      n = (t >= 32 ? length(t & 31, 31) : length(t & 7, 7)) + 2;
      const d = src[i] | (src[i + 1] << 8);
      i += 2;
      next = d & 3;
      if (t >= 32) {
        distance = (d >> 2) + 1;
      } else {
        distance = ((t & 8) << 11) + (d >> 2);
        if (distance === 0) break; // the end of the stream
        distance += 0x4000;
      }
    }
    if (distance > o || o + n > outLength) throw new Error('lzo1x: a match out of range');
    for (let k = 0; k < n; k++, o++) out[o] = out[o - distance]; // may overlap: byte by byte
    literals(next);
    state = next;
  }
  if (o !== outLength) throw new Error(`lzo1x: ${o} bytes, ${outLength} expected`);
  return out;
}
