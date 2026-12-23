// A cabinet as a WAV: 48 kHz, mono, 24 bits.

export function wav24(samples, rate = 48000) {
  const size = samples.length * 3;
  const out = new Uint8Array(44 + size + (size & 1));
  const v = new DataView(out.buffer);
  const tag = (at, s) => [...s].forEach((c, i) => (out[at + i] = c.charCodeAt(0)));
  tag(0, 'RIFF');
  v.setUint32(4, out.length - 8, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 3, true);
  v.setUint16(32, 3, true);
  v.setUint16(34, 24, true);
  tag(36, 'data');
  v.setUint32(40, size, true);
  samples.forEach((x, i) => {
    if (x < -(1 << 23) || x >= 1 << 23) throw new Error('A sample does not fit in 24 bits.');
    out.set([x & 0xff, (x >> 8) & 0xff, (x >> 16) & 0xff], 44 + 3 * i);
  });
  return out;
}
