/**
 * Create/edit form for saved resources (Phase 10, Step 10.1).
 * Also used to save an RSS article into the library (prefilled values).
 */
import { useState } from "react";
import { v4 as uuid } from "uuid";
import { RESOURCE_CATEGORIES, type Resource } from "../../db/models";
import { upsertResource } from "../../db/storage";
import { Button } from "../common/Button";
import { Card } from "../common/Card";
import { Field, Input, Select, TextArea } from "../common/FormElements";

export interface ResourcePrefill {
  title: string;
  url: string;
  description: string;
}

interface ResourceFormProps {
  editingResource?: Resource | null;
  prefill?: ResourcePrefill | null;
  onSaved: () => void;
  onCancel: () => void;
}

export function ResourceForm({
  editingResource,
  prefill,
  onSaved,
  onCancel,
}: ResourceFormProps) {
  const [title, setTitle] = useState(editingResource?.title ?? prefill?.title ?? "");
  const [url, setUrl] = useState(editingResource?.url ?? prefill?.url ?? "");
  const [description, setDescription] = useState(
    editingResource?.description ?? prefill?.description ?? "",
  );
  const [category, setCategory] = useState<string>(
    editingResource?.category ?? "Article",
  );
  const [tagsInput, setTagsInput] = useState(
    editingResource ? editingResource.tags.join(", ") : "",
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    const trimmedTitle = title.trim();
    const trimmedUrl = url.trim();
    if (!trimmedTitle) {
      setError("Give the resource a title.");
      return;
    }
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      setError("URL must start with http:// or https:// (or be left blank).");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const resource: Resource = {
        id: editingResource?.id || uuid(),
        title: trimmedTitle,
        url: trimmedUrl,
        description: description.trim(),
        category:
          (RESOURCE_CATEGORIES as readonly string[]).includes(category)
            ? (category as Resource["category"])
            : "Article",
        tags: tagsInput
          .split(",")
          .map((t) => t.trim())
          .filter((t) => t.length > 0),
        created_at: editingResource?.created_at || now,
        updated_at: now,
      };
      await upsertResource(resource);
      onSaved();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save the resource.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title={editingResource ? "Edit Resource" : "New Resource"}>
      <Field label="Title">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Managing chronic pain flares"
          aria-label="Resource title"
        />
      </Field>
      <Field label="URL">
        <Input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com/article"
          aria-label="Resource URL"
        />
      </Field>
      <Field label="Category">
        <Select
          options={RESOURCE_CATEGORIES}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Resource category"
        />
      </Field>
      <Field label="Description">
        <TextArea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Why you saved this, what it covers..."
          aria-label="Resource description"
        />
      </Field>
      <Field label="Tags (comma separated)">
        <Input
          value={tagsInput}
          onChange={(e) => setTagsInput(e.target.value)}
          placeholder="e.g. pain management, pacing"
          aria-label="Resource tags"
        />
      </Field>
      {error && (
        <p role="alert" style={{ fontSize: "13px", color: "var(--status-danger)", marginBottom: "12px" }}>
          {error}
        </p>
      )}
      <div style={{ display: "flex", gap: "8px" }}>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? "Saving..." : editingResource ? "Update Resource" : "Save Resource"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </Card>
  );
}
