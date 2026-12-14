// Use RMS for long loops, where a single peak in every slice hides the rhythm.
export function peaks(samples, count = 56) {
  const long = samples.length > 100000;
  const values = Array.from({ length: count }, (_, index) => {
    let peak = 0;
    let energy = 0;
    const end = Math.floor((index + 1) * samples.length / count);
    for (let i = Math.floor(index * samples.length / count); i < end; i++) {
      peak = Math.max(peak, Math.abs(samples[i]));
      energy += samples[i] ** 2;
    }
    return long ? energy : peak;
  });
  const max = Math.max(...values) || 1;
  return values.map(value => Math.round(100 * Math.sqrt(value / max)));
}

export function encodeWave(buffer) {
  const channels = buffer.numberOfChannels;
  const bytes = buffer.length * channels * 2;
  const data = new DataView(new ArrayBuffer(44 + bytes));
  function text(at, value) {
    for (let i = 0; i < value.length; i++) data.setUint8(at + i, value.charCodeAt(i));
  }
  text(0, 'RIFF');
  data.setUint32(4, bytes + 36, true);
  text(8, 'WAVEfmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, channels, true);
  data.setUint32(24, buffer.sampleRate, true);
  data.setUint32(28, buffer.sampleRate * channels * 2, true);
  data.setUint16(32, channels * 2, true);
  data.setUint16(34, 16, true);
  text(36, 'data');
  data.setUint32(40, bytes, true);
  const tracks = Array.from({ length: channels }, (_, i) => buffer.getChannelData(i));
  let max = 1;
  for (const track of tracks) {
    for (const sample of track) max = Math.max(max, Math.abs(sample));
  }
  let offset = 44;
  for (let frame = 0; frame < buffer.length; frame++) {
    for (const track of tracks) {
      data.setInt16(offset, Math.round(track[frame] / max * 32767), true);
      offset += 2;
    }
  }
  return new Blob([data], { type: 'audio/wav' });
}
