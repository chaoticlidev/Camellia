import { useState } from "react";
import type { JournalEntry as JournalEntryType } from "../../db/models";
import { Button } from "../common/Button";
import { Card } from "../common/Card";
import { Field, Input, TextArea, Select } from "../common/FormElements";
import { MOODS } from "../../db/models";
import { JournalAudioPlayer } from "./JournalAudioPlayer";

interface JournalEntryProps {
  entry?: JournalEntryType;
  /** Fresh recording blob for a just-transcribed voice entry; persisted by
   *  the parent before this editor opens, used here for immediate preview. */
  audioBlob?: Blob | null;
  onSave: (entry: JournalEntryType) => void;
  onCancel: () => void;
}

export function JournalEntry({ entry, audioBlob, onSave, onCancel }: JournalEntryProps) {
  const [title, setTitle] = useState(entry?.title || "");
  const [content, setContent] = useState(entry?.content || "");
  const [date, setDate] = useState(
    entry?.date || new Date().toISOString().split("T")[0],
  );
  const [mood, setMood] = useState<string>(entry?.mood || "");
  const [tagsInput, setTagsInput] = useState(
    entry?.tags?.join(", ") || "",
  );

  const handleSave = () => {
    const now = new Date().toISOString();
    const tags = tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    const saved: JournalEntryType = {
      id: entry?.id || crypto.randomUUID(),
      title: title.trim(),
      content,
      source: entry?.source || "Typed",
      audioFileName: entry?.audioFileName || null,
      tags,
      date,
      mood: mood || null,
      created_at: entry?.created_at || now,
      updated_at: now,
    };

    onSave(saved);
  };

  return (
    <div style={{ padding: "20px 16px" }}>
      <h2
        style={{
          fontSize: "20px",
          fontWeight: 500,
          color: "var(--c-primary-pink)",
          marginBottom: "16px",
        }}
      >
        {entry ? "Edit Journal Entry" : "New Journal Entry"}
      </h2>

      <Card>
        {(audioBlob || entry?.audioFileName) && (
          <JournalAudioPlayer audioRef={entry?.audioFileName} blob={audioBlob} />
        )}

        <Field label="Title">
          <Input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Entry title"
            aria-label="Journal entry title"
          />
        </Field>

        <Field label="Date">
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Journal entry date"
          />
        </Field>

        <Field label="Mood">
          <Select
            options={MOODS}
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            aria-label="Journal entry mood"
          />
        </Field>

        <Field label="Content (Markdown supported)">
          <TextArea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write your journal entry here..."
            style={{ minHeight: "200px", fontFamily: "monospace", fontSize: "13px" }}
            aria-label="Journal entry content"
          />
        </Field>

        <Field label="Tags (comma separated)">
          <Input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="e.g. headache, fatigue, rest day"
            aria-label="Journal entry tags"
          />
        </Field>

        <div style={{ display: "flex", gap: "8px", marginTop: "16px" }}>
          <Button onClick={handleSave}>
            {entry ? "Update Entry" : "Save Entry"}
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
}
