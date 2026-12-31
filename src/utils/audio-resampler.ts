/**
 * Anti-aliased audio resampling utilities for 16 kHz mono Float32Array PCM.
 * Prepared for TinyASR / sherpa-onnx WASM Web Worker pipelines.
 */

export function getSupportedRecordingMimeType(): string {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return 'audio/webm';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore browser quirks
    }
  }
  return '';
}

export function fileExtensionForMime(mimeType: string): string {
  if (mimeType.includes('mp4')) return 'm4a';
  if (mimeType.includes('ogg')) return 'ogg';
  if (mimeType.includes('mpeg')) return 'mp3';
  if (mimeType.includes('wav')) return 'wav';
  return 'webm';
}

/**
 * Downsamples mono PCM samples using a simple windowed box-averaging low-pass filter
 * to minimize high-frequency aliasing on speech sibilants before linear interpolation.
 */
export function downsampleTo16kHz(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate = 16000
): Float32Array {
  if (input.length === 0) return new Float32Array(0);
  if (inputSampleRate <= 0 || targetSampleRate <= 0) {
    throw new Error('Sample rates must be positive numbers.');
  }
  if (inputSampleRate === targetSampleRate) {
    return new Float32Array(input);
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(outputLength);

  if (ratio > 1) {
    // Low-pass averaging window before decimation to curb aliasing
    for (let i = 0; i < outputLength; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(input.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
      let sum = 0;
      for (let j = start; j < end; j++) {
        sum += input[j];
      }
      result[i] = sum / (end - start);
    }
  } else {
    // Upsample with linear interpolation
    for (let i = 0; i < outputLength; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = input[Math.min(idx, input.length - 1)];
      const s1 = input[Math.min(idx + 1, input.length - 1)];
      result[i] = s0 + (s1 - s0) * frac;
    }
  }

  return result;
}
