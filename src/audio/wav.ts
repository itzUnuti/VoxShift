/** Encodes mono samples as 24-bit PCM WAV. */
export function encodeWav(samples: Float32Array, rate: number): ArrayBuffer {
  const bytes = samples.length * 3;
  const buffer = new ArrayBuffer(44 + bytes + (bytes & 1));
  const v = new DataView(buffer);
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
  text(0, 'RIFF');
  v.setUint32(4, buffer.byteLength - 8, true);
  text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 3, true);
  v.setUint16(32, 3, true);
  v.setUint16(34, 24, true);
  text(36, 'data');
  v.setUint32(40, bytes, true);
  for (let i = 0, at = 44; i < samples.length; i++, at += 3) {
    const x = Math.round(Math.max(-1, Math.min(1, samples[i])) * 8388607);
    v.setUint16(at, x & 0xffff, true);
    v.setInt8(at + 2, x >> 16);
  }
  return buffer;
}
