import { useState, useEffect } from "react";
import type { JournalEntry as JournalEntryType } from "../../db/models";
import { getJournals, deleteJournal, upsertJournal } from "../../db/storage";
import { JournalEntry } from "./JournalEntry";
import { JournalAudioPlayer } from "./JournalAudioPlayer";
import {
  saveJournalMarkdown,
  deleteJournalFiles,
} from "../../services/journalFiles";
import { Button } from "../common/Button";
import { ConfirmModal } from "../common/ConfirmModal";
import { Input } from "../common/FormElements";

interface JournalListProps {
  onNavigateBack?: () => void;
}

export function JournalList({ onNavigateBack }: JournalListProps) {
  const [entries, setEntries] = useState<JournalEntryType[]>([]);
  const [editing, setEditing] = useState<JournalEntryType | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<JournalEntryType | null>(
    null,
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  // Incremental rendering: cap DOM nodes for very long histories.
  const PAGE_SIZE = 50;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const loadEntries = async () => {
    setLoading(true);
    try {
      const data = await getJournals();
      setEntries(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!editing && !creating) {
      loadEntries();
    }
  }, [editing, creating]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  const handleSave = async (entry: JournalEntryType) => {
    await upsertJournal(entry);
    // Mirror to the Markdown file with frontmatter (best-effort; the DB
    // row above is the source of truth if the file write fails).
    await saveJournalMarkdown(entry).catch((err) =>
      console.error("Journal Markdown mirror failed:", err),
    );
    setEditing(null);
    setCreating(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await deleteJournal(deleteTarget.id);
    await deleteJournalFiles(deleteTarget).catch((err) =>
      console.error("Journal file cleanup failed:", err),
    );
    setDeleteTarget(null);
    loadEntries();
  };

  const filteredEntries = entries.filter((entry) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      entry.title.toLowerCase().includes(q) ||
      entry.content.toLowerCase().includes(q) ||
      entry.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  if (creating) {
    return (
      <JournalEntry
        onSave={handleSave}
        onCancel={() => setCreating(false)}
      />
    );
  }

  if (editing) {
    return (
      <JournalEntry
        entry={editing}
        onSave={handleSave}
        onCancel={() => setEditing(null)}
      />
    );
  }

  return (
    <div style={{ padding: "20px 16px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "16px",
        }}
      >
        <h2
          style={{
            fontSize: "20px",
            fontWeight: 500,
            color: "var(--c-primary-pink)",
          }}
        >
          Journal
        </h2>
        <Button onClick={() => setCreating(true)}>
          New Entry
        </Button>
      </div>

      <Input
        type="text"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Search journal entries..."
        aria-label="Search journal entries"
        style={{ marginBottom: "16px" }}
      />

      {loading ? (
        <p
          style={{
            color: "var(--c-text-muted)",
            fontSize: "14px",
            textAlign: "center",
            padding: "40px 0",
          }}
        >
          Loading journal entries...
        </p>
      ) : filteredEntries.length === 0 ? (
        <p
          style={{
            color: "var(--c-text-muted)",
            fontSize: "14px",
            textAlign: "center",
            padding: "40px 0",
          }}
        >
          No journal entries yet. Tap "New Entry" to get started.
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {filteredEntries.slice(0, visibleCount).map((entry) => (
            <div
              key={entry.id}
              style={{
                backgroundColor: "var(--c-bg-card)",
                border: "1px solid var(--c-border)",
                borderRadius: "var(--radius-lg)",
                padding: "14px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  marginBottom: "6px",
                }}
              >
                <div style={{ flex: 1 }}>
                  <h3
                    style={{
                      fontSize: "15px",
                      fontWeight: 500,
                      color: "var(--c-text)",
                      marginBottom: "2px",
                    }}
                  >
                    {entry.title || "Untitled"}
                  </h3>
                  <p
                    style={{
                      fontSize: "12px",
                      color: "var(--c-text-muted)",
                    }}
                  >
                    {entry.date}
                    {entry.source === "Voice-to-Text" ? " -- Voice" : ""}
                    {entry.mood ? ` -- ${entry.mood}` : ""}
                  </p>
                </div>
                <span
                  style={{
                    fontSize: "11px",
                    color: "var(--c-text-muted)",
                    border: "1px solid var(--c-border)",
                    borderRadius: "var(--radius)",
                    padding: "2px 6px",
                    whiteSpace: "nowrap",
                  }}
                >
                  {entry.source}
                </span>
              </div>

              {entry.content && (
                <p
                  style={{
                    fontSize: "13px",
                    color: "var(--c-text-secondary)",
                    lineHeight: 1.5,
                    marginBottom: "8px",
                    maxHeight: "60px",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {entry.content.substring(0, 150)}
                  {entry.content.length > 150 ? "..." : ""}
                </p>
              )}

              {entry.audioFileName && (
                <JournalAudioPlayer audioRef={entry.audioFileName} />
              )}

              {entry.tags.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "4px",
                    marginBottom: "8px",
                  }}
                >
                  {entry.tags.map((tag) => (
                    <span
                      key={tag}
                      style={{
                        fontSize: "10px",
                        color: "var(--c-accent-pink)",
                        border: "1px solid var(--c-accent-pink)",
                        borderRadius: "var(--radius)",
                        padding: "1px 6px",
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              <div style={{ display: "flex", gap: "8px" }}>
                <Button
                  variant="ghost"
                  onClick={() => setEditing(entry)}
                  style={{ padding: "6px 12px", fontSize: "12px" }}
                >
                  Edit
                </Button>
                <Button
                  variant="danger"
                  onClick={() => setDeleteTarget(entry)}
                  style={{ padding: "6px 12px", fontSize: "12px" }}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
          {filteredEntries.length > visibleCount && (
            <Button
              variant="ghost"
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              style={{ alignSelf: "center" }}
            >
              Show more ({filteredEntries.length - visibleCount} remaining)
            </Button>
          )}
        </div>
      )}

      <ConfirmModal
        open={!!deleteTarget}
        title="Delete Journal Entry?"
        message={`Are you sure you want to delete "${deleteTarget?.title || "Untitled"}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
