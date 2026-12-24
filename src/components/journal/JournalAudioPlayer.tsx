/**
 * Inline playback for a journal entry's recorded audio.
 *
 * Accepts either a direct Blob (fresh recording not yet saved) or a durable
 * `audio_file_name` reference, which is loaded through journalFiles.ts
 * (Tauri file under data/journals/, or IndexedDB in the browser). Legacy
 * dead `blob:` references and missing files render a quiet unavailable
 * note instead of a broken player.
 *
 * Controls are custom (play/pause button, cream progress bar, time labels)
 * because the native <audio controls> rendering is fixed white in WebView2
 * and clashes with the theme; styling lives in global.css (.audio-player*).
 */
import { useEffect, useRef, useState } from "react";
import { loadJournalAudioBlob } from "../../services/journalFiles";
import { Icon } from "../common/Icon";

interface JournalAudioPlayerProps {
  audioRef?: string | null;
  blob?: Blob | null;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function JournalAudioPlayer({ audioRef, blob }: JournalAudioPlayerProps) {
  const audioElRef = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;

    const resolve = async () => {
      setUnavailable(false);
      setPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      if (blob) {
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) setUrl(objectUrl);
        return;
      }
      if (audioRef) {
        const loaded = await loadJournalAudioBlob(audioRef);
        if (cancelled) return;
        if (loaded) {
          objectUrl = URL.createObjectURL(loaded);
          setUrl(objectUrl);
        } else {
          setUrl(null);
          setUnavailable(true);
        }
        return;
      }
      setUrl(null);
    };

    void resolve();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [audioRef, blob]);

  const togglePlay = () => {
    const el = audioElRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
    } else {
      el.pause();
    }
  };

  // WebM recordings often report duration=Infinity until probed: seeking
  // far past the end forces the browser to compute the real duration
  // (fires durationchange), then we reset position to the start.
  const handleDurationProbe = (e: React.SyntheticEvent<HTMLAudioElement>) => {
    const el = e.currentTarget;
    if (!Number.isFinite(el.duration)) {
      try {
        el.currentTime = 1e101;
      } catch {
        // Probe failed; duration stays unknown and slider stays disabled-ish.
      }
      return;
    }
    setDuration(el.duration);
    if (el.currentTime > el.duration) {
      el.currentTime = 0;
      setCurrentTime(0);
    }
  };

  const handleSeek = (value: number) => {
    const el = audioElRef.current;
    if (!el || !Number.isFinite(value)) return;
    el.currentTime = value;
    setCurrentTime(value);
  };

  if (unavailable) {
    return (
      <p
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          fontSize: "12px",
          color: "var(--text-muted)",
          marginBottom: "12px",
        }}
      >
        <Icon name="warning" size={14} />
        Recording audio is unavailable for this entry.
      </p>
    );
  }

  if (!url) return null;

  const progressPercent =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div style={{ marginBottom: "12px" }}>
      <div className="section-label" style={{ marginBottom: "6px" }}>
        Recording
      </div>
      <div className="audio-player">
        <button
          type="button"
          className="audio-play-btn"
          onClick={togglePlay}
          aria-label={playing ? "Pause recording" : "Play recording"}
        >
          <Icon name={playing ? "pause" : "play"} size={16} filled={!playing} />
        </button>
        <input
          type="range"
          className="audio-progress"
          min={0}
          max={duration > 0 ? duration : 0}
          step={0.1}
          value={currentTime}
          onChange={(e) => handleSeek(Number(e.target.value))}
          aria-label="Seek recording"
          style={{
            background: `linear-gradient(to right, var(--brand-pink) ${progressPercent}%, #f3e9d2 ${progressPercent}%)`,
          }}
        />
        <span className="audio-time" aria-hidden="true">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>
        <audio
          ref={audioElRef}
          src={url}
          preload="metadata"
          onLoadedMetadata={handleDurationProbe}
          onDurationChange={handleDurationProbe}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />
      </div>
    </div>
  );
}
