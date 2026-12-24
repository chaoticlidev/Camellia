/**
 * Voice journaling recorder.
 *
 * Two transcription paths, chosen by runtime:
 *  - Desktop (Tauri): the recording is decoded and transcribed offline by
 *    local Whisper (whisper.cpp) in the Rust backend. The model downloads
 *    on first use and is cached under data/models/.
 *  - Browser: the Web Speech API live-captures a transcript while the audio
 *    is recorded (it cannot transcribe finished blobs). The audio itself
 *    is still saved locally via IndexedDB.
 *
 * Errors are shown as errors and never injected into the transcript.
 */
import { useState, useCallback, useEffect, useRef } from "react";
import {
  startRecording,
  stopRecording,
  cancelRecording,
  cleanup as cleanupRecorder,
} from "../../services/voiceRecorder";
import {
  transcribeAudio,
  downloadWhisperModel,
  getWhisperModelStatus,
  startLiveTranscription,
  isLiveRecognitionAvailable,
  WHISPER_MODELS,
  WHISPER_LANGUAGES,
  type LiveTranscriptionSession,
} from "../../services/speechToText";
import { isTauriRuntime } from "../../services/journalFiles";
import { Button } from "../common/Button";
import { Card } from "../common/Card";
import { Select } from "../common/FormElements";
import { Icon } from "../common/Icon";

interface VoiceRecorderProps {
  onTranscriptionComplete: (text: string, audioBlob: Blob | null) => void;
}

export function VoiceRecorder({ onTranscriptionComplete }: VoiceRecorderProps) {
  const isDesktop = isTauriRuntime();
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [model, setModel] = useState("tiny");
  const [language, setLanguage] = useState("auto");
  const [modelDownloaded, setModelDownloaded] = useState<boolean | null>(
    isDesktop ? null : false,
  );
  const liveAvailable = isLiveRecognitionAvailable();

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const liveSessionRef = useRef<LiveTranscriptionSession | null>(null);

  const refreshModelStatus = useCallback(
    async (modelName: string) => {
      if (!isDesktop) return;
      try {
        const status = await getWhisperModelStatus(modelName);
        setModelDownloaded(status.downloaded);
      } catch {
        setModelDownloaded(false);
      }
    },
    [isDesktop],
  );

  useEffect(() => {
    void refreshModelStatus(model);
  }, [model, refreshModelStatus]);

  // Cleanup on unmount: stop any active recording and clear timer
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      cleanupRecorder();
    };
  }, []);

  const handleDownloadModel = useCallback(async () => {
    setError(null);
    setDownloading(true);
    try {
      await downloadWhisperModel(model);
      await refreshModelStatus(model);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Whisper model download failed",
      );
    } finally {
      setDownloading(false);
    }
  }, [model, refreshModelStatus]);

  const handleStart = useCallback(async () => {
    setError(null);
    try {
      if (isDesktop && modelDownloaded === false) {
        setError(
          "Download the Whisper model first — transcription runs fully offline on this device.",
        );
        return;
      }
      await startRecording();
      if (!isDesktop && liveAvailable) {
        liveSessionRef.current = startLiveTranscription(
          language === "auto" ? "en-US" : language,
        );
      }
      setRecording(true);
      setRecordingDuration(0);
      timerRef.current = setInterval(() => {
        setRecordingDuration((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not start recording",
      );
    }
  }, [isDesktop, modelDownloaded, liveAvailable, language]);

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecording(false);
  };

  const handleStop = useCallback(async () => {
    stopTimer();
    setTranscribing(true);
    setError(null);

    try {
      const audioBlob = await stopRecording();
      let transcript = "";
      if (isDesktop) {
        transcript = await transcribeAudio(audioBlob, { model, language });
      } else if (liveSessionRef.current) {
        transcript = await liveSessionRef.current.stop();
        liveSessionRef.current = null;
        if (!transcript) {
          throw new Error(
            "No speech was recognized. The recording was not saved — please try again and speak clearly.",
          );
        }
      } else {
        throw new Error(
          "Speech recognition is not available in this browser. Use the desktop app for offline Whisper transcription, or Chrome/Edge/Safari for live recognition.",
        );
      }
      onTranscriptionComplete(transcript, audioBlob);
    } catch (err) {
      // Keep the recording alive for the user? MediaRecorder state is
      // already reset by stopRecording, so surface the error plainly.
      setError(
        err instanceof Error ? err.message : "Transcription failed",
      );
    } finally {
      setTranscribing(false);
    }
  }, [isDesktop, model, language, onTranscriptionComplete]);

  const handleCancel = useCallback(() => {
    stopTimer();
    liveSessionRef.current = null;
    cancelRecording();
    setError(null);
    setRecordingDuration(0);
  }, []);

  const formatDuration = (seconds: number): string => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const needsModel = isDesktop && modelDownloaded === false;
  const modelUnknown = isDesktop && modelDownloaded === null;

  return (
    <Card title="Voice Recording">
      <p
        style={{
          fontSize: "13px",
          color: "var(--text-tertiary)",
          marginBottom: "12px",
          lineHeight: 1.5,
        }}
      >
        {isDesktop
          ? "Record, then stop. Your speech is transcribed offline by Whisper on this device — the audio never leaves it."
          : "Record, then stop. In the browser, speech is recognized live while you speak; the audio is saved on this device."}
      </p>

      {isDesktop && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "8px",
            alignItems: "flex-end",
            marginBottom: "12px",
          }}
        >
          <div style={{ flex: "1 1 160px" }}>
            <label className="field-label" htmlFor="whisper-model">
              Whisper model
            </label>
            <Select
              id="whisper-model"
              options={WHISPER_MODELS.map((m) => ({ value: m.id, label: m.label }))}
              value={model}
              onChange={(e) => setModel(e.target.value)}
              disabled={recording || downloading}
              aria-label="Whisper model"
            />
          </div>
          <div style={{ flex: "1 1 140px" }}>
            <label className="field-label" htmlFor="whisper-language">
              Language
            </label>
            <Select
              id="whisper-language"
              options={WHISPER_LANGUAGES.map((l) => ({
                value: l.code,
                label: l.label,
              }))}
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              disabled={recording}
              aria-label="Transcription language"
            />
          </div>
        </div>
      )}

      {isDesktop && (
        <div style={{ marginBottom: "12px" }}>
          {modelUnknown ? (
            <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>
              Checking for the Whisper model...
            </p>
          ) : needsModel ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                flexWrap: "wrap",
              }}
            >
              <p style={{ fontSize: "12px", color: "var(--text-tertiary)" }}>
                The selected model is not downloaded yet. It downloads once
                from the whisper.cpp project and is then used fully offline.
              </p>
              <Button onClick={handleDownloadModel} disabled={downloading}>
                {downloading ? "Downloading model..." : "Download model"}
              </Button>
            </div>
          ) : (
            <p
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "12px",
                color: "var(--status-success)",
              }}
            >
              <Icon name="success" size={14} />
              Whisper model ready — transcription is fully offline.
            </p>
          )}
        </div>
      )}

      {!isDesktop && !liveAvailable && (
        <p
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            fontSize: "12px",
            color: "var(--status-warning)",
            marginBottom: "12px",
          }}
        >
          <Icon name="warning" size={14} />
          Live speech recognition is not available in this browser; use the
          desktop app for offline Whisper transcription.
        </p>
      )}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          marginBottom: "12px",
          flexWrap: "wrap",
        }}
      >
        {!recording ? (
          <Button
            onClick={handleStart}
            disabled={transcribing || downloading || needsModel || modelUnknown}
          >
            {transcribing ? "Transcribing..." : "Start Recording"}
          </Button>
        ) : (
          <>
            <Button variant="danger" onClick={handleStop}>
              Stop Recording
            </Button>
            <Button variant="ghost" onClick={handleCancel}>
              Discard
            </Button>
          </>
        )}

        {recording && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <div
              style={{
                width: "10px",
                height: "10px",
                borderRadius: "50%",
                backgroundColor: "var(--status-danger)",
                animation: "pulse 1s ease-in-out infinite",
              }}
            />
            <span
              style={{
                fontSize: "14px",
                color: "var(--text-primary)",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {formatDuration(recordingDuration)}
            </span>
          </div>
        )}
      </div>

      {transcribing && (
        <p style={{ fontSize: "13px", color: "var(--brand-pink)" }}>
          Transcribing audio on this device...
        </p>
      )}

      {error && (
        <p
          role="alert"
          style={{
            fontSize: "13px",
            color: "var(--status-danger)",
            marginTop: "8px",
            lineHeight: 1.5,
          }}
        >
          {error}
        </p>
      )}
    </Card>
  );
}
