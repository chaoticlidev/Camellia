/**
 * Reminder audio cue (Phase 12 follow-up from owner testing).
 *
 * A short two-tone WebAudio ding when a reminder toast fires. Synthesized
 * in-page (no audio asset, no network). Toggleable in Settings; defaults
 * ON. AudioContext may start suspended before any user gesture in some
 * browsers — we resume best-effort and never throw into the toast path.
 */
import { SETTING_KEYS, persistSetting } from "./appSettings";

const PREF_KEY = SETTING_KEYS.reminderDing;

export function isReminderDingEnabled(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) !== "false";
  } catch {
    return true;
  }
}

export function setReminderDingEnabled(on: boolean): void {
  persistSetting(PREF_KEY, String(on));
}

let audioContext: AudioContext | null = null;

export function playReminderDing(): void {
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;
    audioContext ??= new Ctor();
    if (audioContext.state === "suspended") {
      void audioContext.resume().catch(() => undefined);
    }
    const ctx = audioContext;
    const startAt = ctx.currentTime + 0.02;
    // D6 -> G6 pleasant two-tone chime, gentle decay.
    const notes: [number, number][] = [
      [1174.66, 0],
      [1567.98, 0.14],
    ];
    for (const [frequency, offset] of notes) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = frequency;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, startAt + offset);
      gain.gain.exponentialRampToValueAtTime(0.16, startAt + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + offset + 0.55);
      osc.connect(gain).connect(ctx.destination);
      osc.start(startAt + offset);
      osc.stop(startAt + offset + 0.6);
    }
  } catch {
    // Audio unavailable (autoplay policy, no device): silent by design.
  }
}
