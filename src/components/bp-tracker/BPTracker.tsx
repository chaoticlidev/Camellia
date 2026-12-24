import { useState, useEffect } from "react";
import { v4 as uuid } from "uuid";
import {
  BP_STATES,
  BP_TIME_TAGS,
  BP_SYMPTOMS,
  type BloodPressure,
} from "../../db/models";
import {
  getBloodPressures,
  upsertBloodPressure,
  deleteBloodPressure,
} from "../../db/storage";
import { enrichBP } from "../../engine/formulas";
import { ChipGroup } from "../common/ChipGroup";
import { Card } from "../common/Card";
import { Field, Input, Select, TextArea } from "../common/FormElements";
import { Button } from "../common/Button";
import { ConfirmModal } from "../common/ConfirmModal";

export function BPTracker() {
  const [entries, setEntries] = useState<BloodPressure[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<BloodPressure>>({
    systolic: 120,
    diastolic: 80,
    pulse: null,
    state: "Sitting",
    medicine: false,
    symptoms: [],
    time_tag: "Morning",
    taken_by: "Self",
    notes: null,
  });

  const load = async () => {
    const all = await getBloodPressures();
    setEntries(all.map(enrichBP));
  };

  useEffect(() => {
    load();
  }, []);

  const update = <K extends keyof BloodPressure>(
    key: K,
    value: BloodPressure[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const save = async () => {
    const now = new Date();
    const entry: BloodPressure = {
      id: uuid(),
      date_tag: `@${now.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`,
      measured_at: now.toISOString(),
      systolic: form.systolic ?? 120,
      diastolic: form.diastolic ?? 80,
      pulse: form.pulse ?? null,
      state: (form.state as any) ?? "Sitting",
      medicine: form.medicine ?? false,
      symptoms: (form.symptoms as any) ?? [],
      time_tag: (form.time_tag as any) ?? "Morning",
      taken_by: form.taken_by ?? "Self",
      notes: form.notes ?? null,
      created_at: now.toISOString(),
    };
    await upsertBloodPressure(entry);
    await load();
    setShowForm(false);
    setForm({
      systolic: 120,
      diastolic: 80,
      pulse: null,
      state: "Sitting",
      medicine: false,
      symptoms: [],
      time_tag: "Morning",
      taken_by: "Self",
      notes: null,
    });
  };

  const remove = async (id: string) => {
    setDeleteTarget(id);
  };

  const confirmDelete = async () => {
    if (deleteTarget) {
      await deleteBloodPressure(deleteTarget);
      await load();
      setDeleteTarget(null);
    }
  };

  return (
    <div style={{ padding: "20px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 500, color: "var(--c-primary-pink)" }}>
          Blood Pressure
        </h2>
        <Button onClick={() => setShowForm(!showForm)}>
          {showForm ? "Cancel" : "+ New"}
        </Button>
      </div>

      {showForm && (
        <Card title="New Reading" accent>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
            <Field label="Systolic (mmHg)">
              <Input
                type="number"
                min="60"
                max="260"
                value={form.systolic ?? ""}
                onChange={(e) => update("systolic", parseInt(e.target.value) || 0)}
              />
            </Field>
            <Field label="Diastolic (mmHg)">
              <Input
                type="number"
                min="40"
                max="160"
                value={form.diastolic ?? ""}
                onChange={(e) => update("diastolic", parseInt(e.target.value) || 0)}
              />
            </Field>
          </div>
          <Field label="Pulse (BPM)">
            <Input
              type="number"
              min="30"
              max="220"
              value={form.pulse ?? ""}
              onChange={(e) =>
                update("pulse", e.target.value ? parseInt(e.target.value) : null)
              }
            />
          </Field>
          <Field label="Position">
            <ChipGroup
              options={BP_STATES}
              selected={form.state ?? "Sitting"}
              onChange={(v) => update("state", v as any)}
            />
          </Field>
          <Field label="Time">
            <ChipGroup
              options={BP_TIME_TAGS}
              selected={form.time_tag ?? "Morning"}
              onChange={(v) => update("time_tag", v as any)}
            />
          </Field>
          <Field label="After medication?">
            <button
              type="button"
              aria-pressed={!!form.medicine}
              onClick={() => update("medicine", !form.medicine)}
              style={{
                padding: "8px 14px",
                borderRadius: "var(--radius)",
                border: form.medicine ? "1px solid var(--c-green)" : "1px solid var(--c-border)",
                backgroundColor: form.medicine ? "var(--c-green)" : "var(--c-bg-input)",
                color: form.medicine ? "var(--c-black)" : "var(--c-text-secondary)",
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              {form.medicine ? "Yes" : "No"}
            </button>
          </Field>
          <Field label="Symptoms">
            <ChipGroup
              options={BP_SYMPTOMS}
              selected={(form.symptoms as string[]) ?? []}
              onChange={(v) => update("symptoms", v as any)}
              multi
            />
          </Field>
          <Field label="Notes">
            <TextArea
              value={form.notes ?? ""}
              onChange={(e) => update("notes", e.target.value || null)}
              placeholder="Optional notes..."
            />
          </Field>
          <Button onClick={save}>Save Reading</Button>
        </Card>
      )}

      {/* Entries list */}
      {entries.map((bp) => (
        <Card key={bp.id}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <div style={{ fontSize: "20px", fontWeight: 500, color: "var(--c-text)" }}>
                {bp.systolic}/{bp.diastolic}
              </div>
              <div style={{ fontSize: "12px", color: "var(--c-text-secondary)", marginTop: "2px" }}>
                {bp.pulse ? `${bp.pulse} BPM` : ""} | {bp.state} | {bp.time_tag}
              </div>
              <div
                style={{
                  marginTop: "6px",
                  padding: "4px 8px",
                  borderRadius: "var(--radius)",
                  border: "1px solid var(--c-border)",
                  backgroundColor:
                    bp.stage === "Normal"
                      ? "var(--c-green)"
                      : bp.stage === "Hypertensive Crisis"
                        ? "var(--c-alert-red)"
                        : "var(--c-warm-accent)",
                  color: bp.stage === "Normal" ? "var(--c-black)" : "var(--c-black)",
                  fontSize: "11px",
                  fontWeight: 500,
                  display: "inline-block",
                }}
              >
                {bp.stage}
              </div>
              <div style={{ fontSize: "11px", color: "var(--c-text-muted)", marginTop: "4px" }}>
                PP: {bp.pulse_pressure} | MAP: {bp.map}
              </div>
              {bp.positional_context && (
                <div style={{ fontSize: "11px", color: "var(--c-text-secondary)", marginTop: "4px" }}>
                  {bp.positional_context}
                </div>
              )}
              {bp.suggestions && (
                <div style={{ fontSize: "11px", color: "var(--c-accent-pink)", marginTop: "4px", fontStyle: "italic" }}>
                  {bp.suggestions}
                </div>
              )}
            </div>
            <button
              onClick={() => remove(bp.id)}
                aria-label={`Delete blood pressure reading ${bp.systolic}/${bp.diastolic} from ${bp.date_tag}`}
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
        </Card>
      ))}

      {entries.length === 0 && !showForm && (
        <p style={{ color: "var(--c-text-muted)", textAlign: "center", marginTop: "40px" }}>
          No blood pressure readings yet. Tap "+ New" to add one.
        </p>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete BP Reading?"
        message="This will permanently remove this blood pressure reading."
        confirmLabel="Delete"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
