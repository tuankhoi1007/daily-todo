let audio: HTMLAudioElement | null = null;
let url: string | null = null;

/** Short synthesized tick, preloaded into an Audio element. About 3KB of PCM. */
export function primeTickSound(): void {
  if (audio) return;
  url = URL.createObjectURL(new Blob([tickWav()], { type: "audio/wav" }));
  audio = new Audio(url);
  audio.preload = "auto";
  audio.volume = 0.35;
  audio.load();
}

export function playTick(): void {
  primeTickSound();
  if (!audio) return;
  audio.currentTime = 0;
  void audio.play().catch(() => undefined);
}

function tickWav(): ArrayBuffer {
  const sampleRate = 22050;
  const count = Math.floor(sampleRate * 0.07);
  const samples = new Int16Array(count);
  for (let i = 0; i < count; i += 1) {
    const t = i / sampleRate;
    const envelope = Math.exp(-t * 46);
    const sample = Math.sin(2 * Math.PI * 1480 * t) * 0.55 + Math.sin(2 * Math.PI * 2320 * t) * 0.2;
    samples[i] = Math.max(-1, Math.min(1, sample * envelope)) * 32767;
  }
  return encodeWav(samples, sampleRate);
}

function encodeWav(samples: Int16Array, sampleRate: number): ArrayBuffer {
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    view.setInt16(offset, samples[i] ?? 0, true);
    offset += 2;
  }
  return buffer;
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
}
