let mediaRecorder: MediaRecorder | null = null;
let audioChunks: Blob[] = [];
let currentStream: MediaStream | null = null;

/**
 * Stops all active media tracks and resets module-level state.
 * Call this on component unmount or when the recorder is no longer needed.
 */
export function cleanup(): void {
  if (currentStream) {
    currentStream.getTracks().forEach((t) => t.stop());
    currentStream = null;
  }
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    try {
      mediaRecorder.stop();
    } catch {
      // Already stopped or in invalid state — ignore
    }
  }
  mediaRecorder = null;
  audioChunks = [];
}

export function isRecording(): boolean {
  return mediaRecorder !== null && mediaRecorder.state === "recording";
}

export async function requestMicrophonePermission(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return true;
  } catch {
    return false;
  }
}

/** Pick the first supported recording mime type from the preference list.
 *  Pure given an `isSupported` probe, so it is unit-testable without a
 *  real MediaRecorder. Returns "" when only the browser default works. */
export function pickSupportedMimeType(
  isSupported: (mimeType: string) => boolean,
): string {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg",
  ];
  for (const candidate of candidates) {
    if (isSupported(candidate)) return candidate;
  }
  return "";
}

/** Discard the in-progress recording without producing a blob. */
export function cancelRecording(): void {
  cleanup();
}

export async function startRecording(): Promise<void> {
  if (isRecording()) return;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    currentStream = stream;

    const mimeType = pickSupportedMimeType((m) =>
      MediaRecorder.isTypeSupported(m),
    );

    mediaRecorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);
    audioChunks = [];

    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        audioChunks.push(event.data);
      }
    };

    mediaRecorder.start(250);
  } catch (err) {
    console.error("Failed to start recording:", err);
    throw new Error(
      `Could not start recording: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export function stopRecording(): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (!mediaRecorder || mediaRecorder.state !== "recording") {
      reject(new Error("No active recording to stop."));
      return;
    }

    const recorder = mediaRecorder;

    recorder.onstop = () => {
      const blob = new Blob(audioChunks, {
        type: recorder.mimeType || "audio/webm",
      });
      audioChunks = [];

      // Clean up stream tracks after recording stops
      if (currentStream) {
        currentStream.getTracks().forEach((t) => t.stop());
        currentStream = null;
      }
      mediaRecorder = null;

      resolve(blob);
    };

    recorder.onerror = () => {
      // Clean up stream tracks on error too
      if (currentStream) {
        currentStream.getTracks().forEach((t) => t.stop());
        currentStream = null;
      }
      mediaRecorder = null;
      reject(new Error("Recording error occurred."));
    };

    recorder.stop();
  });
}

export function getRecordingBlob(): Blob | null {
  if (audioChunks.length === 0) return null;
  const blob = new Blob(audioChunks, {
    type: mediaRecorder?.mimeType || "audio/webm",
  });
  audioChunks = [];
  return blob;
}
