import { useState, useEffect } from "react";
import { v4 as uuid } from "uuid";
import {
  TRIGGER_CATEGORIES,
  INTENSITY_LEVELS,
  TRIGGER_FREQUENCY,
  type Trigger,
} from "../../db/models";
import { getTriggers, upsertTrigger, deleteTrigger } from "../../db/storage";
import { impactScore } from "../../engine/formulas";
import { ChipGroup } from "../common/ChipGroup";
import { Card } from "../common/Card";
import { Field, Input, TextArea } from "../common/FormElements";
import { Button } from "../common/Button";
import { ConfirmModal } from "../common/ConfirmModal";

export function TriggerList() {
  const [triggers, setTriggers] = useState<Trigger[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Trigger>>({
    trigger_event: "",
    date: new Date().toISOString().split("T")[0],
    category: "Physical",
    intensity: "Medium",
    frequency: "Occasionally",
    associated_factors: [],
    location: null,
    pattern_notes: null,
    response_reaction: null,
  });

  const load = async () => setTriggers(await getTriggers());
  useEffect(() => { load(); }, []);

  const update = <K extends keyof Trigger>(key: K, value: Trigger[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const save = async () => {
    const now = new Date().toISOString();
    const entry: Trigger = {
      id: editingId || uuid(),
      trigger_event: form.trigger_event ?? "",
      date: form.date ?? new Date().toISOString().split("T")[0],
      category: (form.category as any) ?? "Physical",
      intensity: (form.intensity as any) ?? "Medium",
      frequency: (form.frequency as any) ?? "Occasionally",
      associated_factors: (form.associated_factors as any) ?? [],
      location: form.location ?? null,
      pattern_notes: form.pattern_notes ?? null,
      response_reaction: form.response_reaction ?? null,
      created_at: form.created_at || now,
    };
    await upsertTrigger(entry);
    await load();
    resetForm();
  };

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm({
      trigger_event: "",
      date: new Date().toISOString().split("T")[0],
      category: "Physical",
      intensity: "Medium",
      frequency: "Occasionally",
      associated_factors: [],
      location: null,
      pattern_notes: null,
      response_reaction: null,
    });
  };

  const edit = (t: Trigger) => {
    setForm(t);
    setEditingId(t.id);
    setShowForm(true);
  };

  const remove = async (id: string) => {
    setDeleteTarget(id);
  };

  const confirmDelete = async () => {
    if (deleteTarget) {
      await deleteTrigger(deleteTarget);
      await load();
      setDeleteTarget(null);
    }
  };

  return (
    <div style={{ padding: "20px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 500, color: "var(--c-primary-pink)" }}>
          Triggers
        </h2>
        <Button onClick={() => { resetForm(); setShowForm(true); }}>+ New</Button>
      </div>

      {showForm && (
        <Card title={editingId ? "Edit Trigger" : "New Trigger"} accent>
          <Field label="Trigger name">
            <Input
              value={form.trigger_event ?? ""}
              onChange={(e) => update("trigger_event", e.target.value)}
              placeholder="e.g. Loud restaurant"
            />
          </Field>
          <Field label="Date">
            <Input
              type="date"
              value={form.date ?? ""}
              onChange={(e) => update("date", e.target.value)}
            />
          </Field>
          <Field label="Category">
            <ChipGroup
              options={TRIGGER_CATEGORIES}
              selected={form.category ?? "Physical"}
              onChange={(v) => update("category", v as any)}
            />
          </Field>
          <Field label="Intensity">
            <ChipGroup
              options={INTENSITY_LEVELS}
              selected={form.intensity ?? "Medium"}
              onChange={(v) => update("intensity", v as any)}
            />
          </Field>
          <Field label="Frequency">
            <ChipGroup
              options={TRIGGER_FREQUENCY}
              selected={form.frequency ?? "Occasionally"}
              onChange={(v) => update("frequency", v as any)}
            />
          </Field>
          <Field label="Location">
            <Input
              value={form.location ?? ""}
              onChange={(e) => update("location", e.target.value || null)}
              placeholder="e.g. Home, Work, Outdoors"
            />
          </Field>
          <Field label="Pattern Notes">
            <TextArea
              value={form.pattern_notes ?? ""}
              onChange={(e) => update("pattern_notes", e.target.value || null)}
              placeholder="Observations about this trigger..."
            />
          </Field>
          <Field label="Body's Response">
            <TextArea
              value={form.response_reaction ?? ""}
              onChange={(e) => update("response_reaction", e.target.value || null)}
              placeholder="How your body reacts to this trigger..."
            />
          </Field>
          <div style={{ display: "flex", gap: "8px" }}>
            <Button onClick={save}>{editingId ? "Update" : "Add"}</Button>
            <Button variant="ghost" onClick={resetForm}>Cancel</Button>
          </div>
        </Card>
      )}

      {triggers.map((t) => {
        const score = impactScore(t.intensity, t.frequency);
        const scoreLabel =
          score >= 75 ? "High Impact" : score >= 50 ? "Medium Impact" : score >= 25 ? "Low Impact" : "Minimal Impact";
        return (
          <Card key={t.id}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: "15px", fontWeight: 500, color: "var(--c-text)" }}>
                  {t.trigger_event}
                </div>
                <div style={{ fontSize: "12px", color: "var(--c-text-secondary)", marginTop: "2px" }}>
                  {t.date} | {t.category} | {t.location ?? "No location"}
                </div>
                <div style={{ display: "flex", gap: "6px", marginTop: "6px" }}>
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: "var(--radius)",
                      border: "1px solid var(--c-border)",
                      backgroundColor: "var(--c-bg-input)",
                      fontSize: "11px",
                      color: "var(--c-text-secondary)",
                    }}
                  >
                    {t.intensity}
                  </span>
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: "var(--radius)",
                      border: "1px solid var(--c-border)",
                      backgroundColor: "var(--c-bg-input)",
                      fontSize: "11px",
                      color: "var(--c-text-secondary)",
                    }}
                  >
                    {scoreLabel} ({score}%)
                  </span>
                </div>
                {t.pattern_notes && (
                  <div style={{ fontSize: "11px", color: "var(--c-text-muted)", marginTop: "4px" }}>
                    {t.pattern_notes}
                  </div>
                )}
              </div>
              <div style={{ display: "flex", gap: "4px" }}>
                <button
                  onClick={() => edit(t)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--c-accent-pink)",
                    cursor: "pointer",
                    fontSize: "12px",
                    padding: "4px",
                  }}
                >
                  Edit
                </button>
                <button
                  onClick={() => remove(t.id)}
                aria-label={`Delete trigger "${t.trigger_event}"`}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--c-text-muted)",
                    cursor: "pointer",
                    fontSize: "16px",
                    padding: "4px",
                  }}
                >
                  x
                </button>
              </div>
            </div>
          </Card>
        );
      })}

      {triggers.length === 0 && !showForm && (
        <p style={{ color: "var(--c-text-muted)", textAlign: "center", marginTop: "40px" }}>
          No triggers tracked yet. Tap "+ New" to add one.
        </p>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete Trigger?"
        message="This will permanently remove this trigger entry."
        confirmLabel="Delete"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
