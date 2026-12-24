import { useState, useEffect } from "react";
import { v4 as uuid } from "uuid";
import {
  BODY_SYSTEM_CATEGORIES,
  SYMPTOM_STATUS,
  SYMPTOM_FREQUENCY,
  TYPICAL_SEVERITY,
  RELIEF_MEASURES,
  WORSENING_FACTORS,
  type ChronicSymptom,
} from "../../db/models";
import {
  getChronicSymptoms,
  upsertChronicSymptom,
  deleteChronicSymptom,
} from "../../db/storage";
import { symptomSummary } from "../../engine/formulas";
import { ChipGroup } from "../common/ChipGroup";
import { Card } from "../common/Card";
import { Field, Input, Select, TextArea } from "../common/FormElements";
import { Button } from "../common/Button";
import { ConfirmModal } from "../common/ConfirmModal";

export function ChronicSymptomList() {
  const [symptoms, setSymptoms] = useState<ChronicSymptom[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<ChronicSymptom>>({
    chronic_symptom: "",
    category: "Multi Category",
    status: "Active and Managed",
    frequency: "Unpredictable",
    typical_severity: "Variable",
    relief_measures: [],
    worsening_factors: [],
  });

  const load = async () => {
    setSymptoms(await getChronicSymptoms());
  };
  useEffect(() => { load(); }, []);

  const update = <K extends keyof ChronicSymptom>(key: K, value: ChronicSymptom[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const save = async () => {
    const now = new Date().toISOString();
    const entry: ChronicSymptom = {
      id: editingId || uuid(),
      chronic_symptom: form.chronic_symptom ?? "",
      category: (form.category as any) ?? "Multi Category",
      status: (form.status as any) ?? "Active and Managed",
      first_noticed: form.first_noticed ?? null,
      frequency: (form.frequency as any) ?? "Unpredictable",
      typical_severity: (form.typical_severity as any) ?? "Variable",
      relief_measures: (form.relief_measures as any) ?? [],
      worsening_factors: (form.worsening_factors as any) ?? [],
      last_reviewed: form.last_reviewed ?? null,
      created_at: form.created_at || now,
    };
    await upsertChronicSymptom(entry);
    await load();
    resetForm();
  };

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm({
      chronic_symptom: "",
      category: "Multi Category",
      status: "Active and Managed",
      frequency: "Unpredictable",
      typical_severity: "Variable",
      relief_measures: [],
      worsening_factors: [],
    });
  };

  const edit = (s: ChronicSymptom) => {
    setForm(s);
    setEditingId(s.id);
    setShowForm(true);
  };

  const remove = async (id: string) => {
    setDeleteTarget(id);
  };

  const confirmDelete = async () => {
    if (deleteTarget) {
      await deleteChronicSymptom(deleteTarget);
      await load();
      setDeleteTarget(null);
    }
  };

  return (
    <div style={{ padding: "20px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 500, color: "var(--c-primary-pink)" }}>
          Chronic Symptoms
        </h2>
        <Button onClick={() => { resetForm(); setShowForm(true); }}>+ New</Button>
      </div>

      {showForm && (
        <Card title={editingId ? "Edit Symptom" : "New Symptom"} accent>
          <Field label="Symptom name">
            <Input
              value={form.chronic_symptom ?? ""}
              onChange={(e) => update("chronic_symptom", e.target.value)}
              placeholder="e.g. Post-Exertional Malaise"
            />
          </Field>
          <Field label="Category">
            <ChipGroup
              options={BODY_SYSTEM_CATEGORIES}
              selected={form.category ?? "Multi Category"}
              onChange={(v) => update("category", v as any)}
            />
          </Field>
          <Field label="Status">
            <ChipGroup
              options={SYMPTOM_STATUS}
              selected={form.status ?? "Active and Managed"}
              onChange={(v) => update("status", v as any)}
            />
          </Field>
          <Field label="Frequency">
            <ChipGroup
              options={SYMPTOM_FREQUENCY}
              selected={form.frequency ?? "Unpredictable"}
              onChange={(v) => update("frequency", v as any)}
            />
          </Field>
          <Field label="Typical Severity">
            <ChipGroup
              options={TYPICAL_SEVERITY}
              selected={form.typical_severity ?? "Variable"}
              onChange={(v) => update("typical_severity", v as any)}
            />
          </Field>
          <Field label="Relief Measures">
            <ChipGroup
              options={RELIEF_MEASURES}
              selected={(form.relief_measures as string[]) ?? []}
              onChange={(v) => update("relief_measures", v as any)}
              multi
            />
          </Field>
          <Field label="Worsening Factors">
            <ChipGroup
              options={WORSENING_FACTORS}
              selected={(form.worsening_factors as string[]) ?? []}
              onChange={(v) => update("worsening_factors", v as any)}
              multi
            />
          </Field>
          <Field label="First Noticed">
            <Input
              type="date"
              value={form.first_noticed ?? ""}
              onChange={(e) => update("first_noticed", e.target.value || null)}
            />
          </Field>
          <Field label="Last Reviewed">
            <Input
              type="date"
              value={form.last_reviewed ?? ""}
              onChange={(e) => update("last_reviewed", e.target.value || null)}
            />
          </Field>
          <div style={{ display: "flex", gap: "8px" }}>
            <Button onClick={save}>{editingId ? "Update" : "Add"}</Button>
            <Button variant="ghost" onClick={resetForm}>Cancel</Button>
          </div>
        </Card>
      )}

      {symptoms.map((s) => (
        <Card key={s.id}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: "15px", fontWeight: 500, color: "var(--c-text)" }}>
                {s.chronic_symptom}
              </div>
              <div style={{ fontSize: "12px", color: "var(--c-text-secondary)", marginTop: "2px" }}>
                {s.category} | {s.status.replace(" and ", " & ")} | {s.typical_severity}
              </div>
              <div style={{ fontSize: "11px", color: "var(--c-text-muted)", marginTop: "4px" }}>
                {s.frequency} | Relief: {s.relief_measures.length > 0 ? s.relief_measures.join(", ") : "none listed"}
              </div>
            </div>
            <div style={{ display: "flex", gap: "4px" }}>
              <button
                onClick={() => edit(s)}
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
                onClick={() => remove(s.id)}
                aria-label={`Delete symptom "${s.chronic_symptom}"`}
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
      ))}

      {symptoms.length === 0 && !showForm && (
        <p style={{ color: "var(--c-text-muted)", textAlign: "center", marginTop: "40px" }}>
          No chronic symptoms tracked yet. Tap "+ New" to add one.
        </p>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete Symptom?"
        message="This will permanently remove this chronic symptom and all its data."
        confirmLabel="Delete"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
