/**
 * Phase 7 journal tests: Markdown-with-frontmatter rendering, audio sample
 * conversion, and recorder mime selection. The Whisper inference itself is
 * covered by the Rust ignored integration test in src-tauri/src/voice.rs
 * (needs a downloaded model + speech WAV; see Camellia SESSION - Public).
 */
import { describe, it, expect } from "vitest";
import { buildJournalMarkdown } from "../services/journalFiles";
import { floatSamplesToInt16, int16ToBase64 } from "../services/audioDecode";
import { pickSupportedMimeType } from "../services/voiceRecorder";
import type { JournalEntry } from "../db/models";

function makeEntry(overrides: Partial<JournalEntry> = {}): JournalEntry {
  return {
    id: "550e8400-e29b-41d4-a716-446655440000",
    title: "Morning check-in",
    content: "Slept badly, headache since lunch.",
    source: "Voice-to-Text",
    audioFileName: "2026/12/550e8400-e29b-41d4-a716-446655440000.webm",
    tags: ["migraine", "sleep"],
    date: "2026-12-21",
    mood: "Meh Mood",
    created_at: "2026-12-21T09:00:00.000Z",
    updated_at: "2026-12-21T09:05:00.000Z",
    ...overrides,
  };
}

describe("buildJournalMarkdown", () => {
  it("writes YAML frontmatter followed by the body", () => {
    const md = buildJournalMarkdown(makeEntry());
    expect(md.startsWith("---\n")).toBe(true);
    expect(md).toContain('id: "550e8400-e29b-41d4-a716-446655440000"');
    expect(md).toContain('title: "Morning check-in"');
    expect(md).toContain('date: "2026-12-21"');
    expect(md).toContain('source: "Voice-to-Text"');
    expect(md).toContain('mood: "Meh Mood"');
    expect(md).toContain('tags: ["migraine", "sleep"]');
    expect(md).toContain(
      'audio_file_name: "2026/12/550e8400-e29b-41d4-a716-446655440000.webm"',
    );
    expect(md).toContain("---\n\nSlept badly, headache since lunch.\n");
  });

  it("escapes quotes and newlines in scalar fields", () => {
    const md = buildJournalMarkdown(
      makeEntry({
        title: 'A "quoted" title\nsecond line',
        mood: null,
        audioFileName: null,
        tags: [],
      }),
    );
    expect(md).toContain('title: "A \\"quoted\\" title\\nsecond line"');
    expect(md).toContain("mood: null");
    expect(md).toContain("audio_file_name: null");
    expect(md).toContain("tags: []");
  });

  it("handles empty content without a trailing body", () => {
    const md = buildJournalMarkdown(makeEntry({ content: "" }));
    expect(md.endsWith("---\n")).toBe(true);
  });
});

describe("floatSamplesToInt16", () => {
  it("converts and clamps samples", () => {
    const out = floatSamplesToInt16([0, 0.5, -0.5, 1, -1, 2, -2, NaN]);
    // Note: Math.round(-0.5 * 32767) is -16383 (rounds half toward +inf).
    expect(Array.from(out)).toEqual([0, 16384, -16383, 32767, -32768, 32767, -32768, 0]);
  });

  it("produces little-endian base64", () => {
    // 0x0102 little-endian bytes are 02 01 -> base64 "AgE="
    expect(int16ToBase64(new Int16Array([0x0102]))).toBe("AgE=");
    expect(int16ToBase64(new Int16Array([0, -1, 256]))).toBe(
      Buffer.from([0x00, 0x00, 0xff, 0xff, 0x00, 0x01]).toString("base64"),
    );
  });
});

describe("pickSupportedMimeType", () => {
  it("prefers webm/opus, then webm, then mp4", () => {
    const supported = new Set(["audio/webm;codecs=opus", "audio/mp4"]);
    expect(pickSupportedMimeType((m) => supported.has(m))).toBe(
      "audio/webm;codecs=opus",
    );
    supported.delete("audio/webm;codecs=opus");
    expect(pickSupportedMimeType((m) => supported.has(m))).toBe("audio/mp4");
  });

  it("returns empty string when nothing is supported", () => {
    expect(pickSupportedMimeType(() => false)).toBe("");
  });
});
