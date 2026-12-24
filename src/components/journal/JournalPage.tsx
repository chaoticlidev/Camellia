/**
 * Journal page: list, typed entries, and voice entries.
 *
 * Voice flow: VoiceRecorder returns the transcript plus the recorded blob;
 * the blob is immediately persisted through journalFiles.ts (desktop file
 * under data/journals/YYYY/MM/, browser IndexedDB) and the returned durable
 * reference is stored as the entry's audioFileName. Cancelling the editor
 * deletes that saved audio so no orphan files remain. Every save also
 * mirrors the entry to its Markdown file with frontmatter.
 */
import { useRef, useState } from "react";
import type { JournalEntry as JournalEntryType } from "../../db/models";
import { upsertJournal } from "../../db/storage";
import {
  saveJournalAudio,
  saveJournalMarkdown,
  deleteJournalAudio,
} from "../../services/journalFiles";
import { JournalList } from "./JournalList";
import { JournalEntry } from "./JournalEntry";
import { VoiceRecorder } from "./VoiceRecorder";
import { Button } from "../common/Button";

type View = "list" | "voice" | "new";

interface PendingVoiceEntry {
  entry: JournalEntryType;
  audioBlob: Blob;
}

export function JournalPage() {
  const [view, setView] = useState<View>("list");
  const pendingRef = useRef<PendingVoiceEntry | null>(null);
  const [pending, setPending] = useState<PendingVoiceEntry | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const clearPending = (deleteAudio: boolean) => {
    const current = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    if (deleteAudio && current?.entry.audioFileName) {
      void deleteJournalAudio(current.entry.audioFileName);
    }
  };

  const handleVoiceComplete = async (text: string, audioBlob: Blob | null) => {
    setVoiceError(null);
    const now = new Date().toISOString();
    const date = now.split("T")[0];
    const id = crypto.randomUUID();

    let audioRef: string | null = null;
    if (audioBlob) {
      try {
        audioRef = await saveJournalAudio(id, date, audioBlob);
      } catch (err) {
        setVoiceError(
          `Recording could not be saved (${
            err instanceof Error ? err.message : String(err)
          }). The transcript is kept below; save it as a typed entry.`,
        );
        audioRef = null;
      }
    }

    const entry: JournalEntryType = {
      id,
      title: "",
      content: text,
      source: "Voice-to-Text",
      audioFileName: audioRef,
      tags: [],
      date,
      mood: null,
      created_at: now,
      updated_at: now,
    };
    const next: PendingVoiceEntry = {
      entry,
      audioBlob: audioBlob ?? new Blob([], { type: "audio/webm" }),
    };
    pendingRef.current = next;
    setPending(next);
    setView("new");
  };

  if (view === "voice") {
    return (
      <div style={{ padding: "20px 16px" }}>
        <h2 className="page-title">Voice Journal</h2>
        <VoiceRecorder
          onTranscriptionComplete={(text, blob) =>
            void handleVoiceComplete(text, blob)
          }
        />
        <div style={{ marginTop: "12px" }}>
          <Button variant="ghost" onClick={() => setView("list")}>
            Back to Journal
          </Button>
        </div>
      </div>
    );
  }

  if (view === "new" && pending) {
    return (
      <div>
        {voiceError && (
          <p
            role="alert"
            style={{
              padding: "12px 16px 0",
              fontSize: "13px",
              color: "var(--status-warning)",
              lineHeight: 1.5,
            }}
          >
            {voiceError}
          </p>
        )}
        <JournalEntry
          entry={pending.entry}
          audioBlob={pending.audioBlob}
          onSave={async (entry) => {
            await upsertJournal(entry);
            await saveJournalMarkdown(entry).catch((err) =>
              console.error("Journal Markdown mirror failed:", err),
            );
            clearPending(false);
            setView("list");
          }}
          onCancel={() => {
            clearPending(true);
            setView("list");
          }}
        />
      </div>
    );
  }

  return (
    <div>
      <div
        style={{
          padding: "0 16px",
          display: "flex",
          gap: "8px",
          marginBottom: "4px",
        }}
      >
        <Button variant="ghost" onClick={() => setView("voice")} style={{ flex: 1 }}>
          Voice Entry
        </Button>
      </div>
      <JournalList />
    </div>
  );
}
