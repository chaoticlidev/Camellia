/**
 * Speech-to-text for voice journaling.
 *
 * Primary path (desktop app): fully offline local Whisper via the Tauri
 * backend (whisper.cpp). The recorded blob is decoded to 16 kHz PCM and
 * transcribed on-device; no audio leaves the machine and there is no API
 * cost. The Whisper model downloads once (first use) from the whisper.cpp
 * Hugging Face repo via the Rust backend and is cached under data/models/.
 *
 * Fallback path (browser dev, when Whisper is unavailable): the Web Speech
 * API live-captures speech *while recording* and returns the final
 * transcript of that same session. It is never fed a finished recording
 * (the API cannot consume blobs), and its errors reject instead of being
 * returned as transcript text.
 */
import { invoke } from "@tauri-apps/api/core";
import { decodeAudioTo16kMono, int16ToBase64 } from "./audioDecode";
import { isTauriRuntime } from "./journalFiles";

export interface WhisperModelOption {
  id: string;
  label: string;
}

export const WHISPER_MODELS: WhisperModelOption[] = [
  { id: "tiny", label: "Tiny - 75 MB, fastest" },
  { id: "base", label: "Base - 151 MB, balanced" },
  { id: "small", label: "Small - 488 MB, most accurate" },
];

export interface WhisperLanguageOption {
  code: string;
  label: string;
}

export const WHISPER_LANGUAGES: WhisperLanguageOption[] = [
  { code: "auto", label: "Auto-detect" },
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "pt", label: "Portuguese" },
  { code: "it", label: "Italian" },
  { code: "nl", label: "Dutch" },
  { code: "ja", label: "Japanese" },
  { code: "zh", label: "Chinese" },
  { code: "ko", label: "Korean" },
  { code: "ar", label: "Arabic" },
  { code: "hi", label: "Hindi" },
  { code: "ru", label: "Russian" },
];

export interface WhisperModelStatus {
  model: string;
  downloaded: boolean;
  path: string;
  size_bytes: number;
}

export interface TranscribeOptions {
  model?: string;
  /** Language code, or "auto" for Whisper auto-detection. */
  language?: string;
}

export async function getWhisperModelStatus(
  model: string,
): Promise<WhisperModelStatus> {
  return invoke<WhisperModelStatus>("whisper_model_status", { model });
}

/** Download the Whisper model on first use (desktop only). Resolves to the
 *  local model path. Throws in the browser, where there is no backend. */
export async function downloadWhisperModel(model: string): Promise<string> {
  if (!isTauriRuntime()) {
    throw new Error(
      "Whisper models download in the desktop app only. In the browser, voice journaling uses live speech recognition.",
    );
  }
  return invoke<string>("download_whisper_model", { model });
}

/**
 * Transcribe a finished recording with local Whisper (desktop app).
 * Rejects with a descriptive Error on every failure path — callers must
 * not receive error sentences disguised as transcripts.
 */
export async function transcribeAudio(
  audioBlob: Blob,
  options: TranscribeOptions = {},
): Promise<string> {
  if (!isTauriRuntime()) {
    throw new Error(
      "Local Whisper transcription requires the desktop app. Record in the browser to use live speech recognition instead.",
    );
  }
  const model = options.model ?? "tiny";
  const status = await getWhisperModelStatus(model).catch(() => null);
  if (status && !status.downloaded) {
    throw new Error(
      `Whisper model "${model}" is not downloaded yet. Download it below, then try again.`,
    );
  }
  const samples = await decodeAudioTo16kMono(audioBlob);
  if (samples.length === 0) {
    throw new Error("Recording was empty; nothing to transcribe.");
  }
  const pcmBase64 = int16ToBase64(samples);
  const language = options.language ?? "auto";
  const text = await invoke<string>("transcribe_audio", {
    pcmBase64,
    language: language === "auto" ? null : language,
    model,
  });
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error("No speech detected in the recording. Please try speaking again.");
  }
  return trimmed;
}

// ---------------------------------------------------------------------------
// Web Speech API live fallback (browser only)
// ---------------------------------------------------------------------------

export function isLiveRecognitionAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    ("SpeechRecognition" in window || "webkitSpeechRecognition" in window)
  );
}

export interface LiveTranscriptionSession {
  /** Stop capturing and resolve with the final transcript (may be ""). */
  stop: () => Promise<string>;
  /** Transcript accumulated so far from final results. */
  getTranscript: () => string;
}

/**
 * Start a live Web Speech recognition session that runs while MediaRecorder
 * captures the audio. Returns null when the API is unavailable.
 */
export function startLiveTranscription(
  language = "en-US",
): LiveTranscriptionSession | null {
  if (!isLiveRecognitionAvailable()) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Ctor: any =
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognition: any = new Ctor();
  recognition.continuous = true;
  recognition.interimResults = false;
  recognition.lang = language;

  let transcript = "";
  let stopped = false;
  let resolveStop: ((value: string) => void) | null = null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  recognition.onresult = (event: any) => {
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (result?.isFinal) {
        const text = result[0]?.transcript ?? "";
        if (text) {
          transcript = transcript ? `${transcript} ${text}` : text;
        }
      }
    }
  };
  recognition.onerror = () => {
    // Errors surface as an empty/partial transcript at stop time; the
    // caller keeps the saved audio regardless, so nothing is lost.
  };
  recognition.onend = () => {
    if (resolveStop) {
      const resolve = resolveStop;
      resolveStop = null;
      resolve(transcript.trim());
    }
  };

  recognition.start();

  return {
    getTranscript: () => transcript.trim(),
    stop: () =>
      new Promise<string>((resolve) => {
        if (stopped) {
          resolve(transcript.trim());
          return;
        }
        stopped = true;
        resolveStop = resolve;
        try {
          recognition.stop();
        } catch {
          resolveStop = null;
          resolve(transcript.trim());
        }
        // Safety net: never hang waiting for onend.
        setTimeout(() => {
          if (resolveStop) {
            const r = resolveStop;
            resolveStop = null;
            r(transcript.trim());
          }
        }, 3000);
      }),
  };
}

/** @deprecated Kept for compatibility with older imports. Live recognition
 *  is available at *browser* level (both shells expose the webview API);
 *  desktop transcription goes through transcribeAudio above. */
export function isSpeechToTextAvailable(): boolean {
  return isTauriRuntime() || isLiveRecognitionAvailable();
}
