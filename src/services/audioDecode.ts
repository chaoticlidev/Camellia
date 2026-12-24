/**
 * Audio decoding for local Whisper transcription.
 *
 * Whisper (whisper.cpp, via the Tauri backend) consumes raw 16 kHz mono
 * PCM. The recorder produces webm/opus or mp4 blobs depending on the
 * webview, so the blob is decoded with the Web Audio API and resampled
 * with an OfflineAudioContext, then converted to little-endian int16
 * samples (base64) for IPC. This keeps decoding in the frontend, where
 * the platform codecs already live, and the Rust side stays codec-free.
 */

export const WHISPER_SAMPLE_RATE = 16000;

/** Convert float samples in [-1, 1] to int16 PCM, clamping out-of-range
 *  values and treating NaN as silence. Pure; unit-tested. */
export function floatSamplesToInt16(samples: ArrayLike<number>): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const value = samples[i] ?? 0;
    if (!Number.isFinite(value)) {
      out[i] = 0;
    } else if (value >= 1) {
      out[i] = 32767;
    } else if (value <= -1) {
      out[i] = -32768;
    } else {
      out[i] = Math.round(value * 32767);
    }
  }
  return out;
}

/** Encode int16 PCM samples as base64 of their little-endian bytes. */
export function int16ToBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let binary = "";
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Decode an audio blob to 16 kHz mono int16 PCM samples.
 * Uses decodeAudioData for codec support, then OfflineAudioContext for
 * channel mixing and resampling. Throws on undecodable input.
 */
export async function decodeAudioTo16kMono(blob: Blob): Promise<Int16Array> {
  const AudioContextCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioContextCtor) {
    throw new Error("Web Audio API is not available in this browser.");
  }
  const buffer = await blob.arrayBuffer();
  const decodeCtx = new AudioContextCtor();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(buffer.slice(0));
  } finally {
    await decodeCtx.close().catch(() => undefined);
  }
  if (decoded.length === 0) {
    throw new Error("Recording decoded to no audio samples.");
  }

  let mono: Float32Array;
  if (decoded.sampleRate === WHISPER_SAMPLE_RATE && decoded.numberOfChannels === 1) {
    mono = decoded.getChannelData(0);
  } else {
    const offline = new OfflineAudioContext(
      1,
      Math.max(1, Math.ceil(decoded.duration * WHISPER_SAMPLE_RATE)),
      WHISPER_SAMPLE_RATE,
    );
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const rendered = await offline.startRendering();
    mono = rendered.getChannelData(0);
  }
  return floatSamplesToInt16(mono);
}
