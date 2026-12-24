import { useState, useEffect } from "react";
import { v4 as uuid } from "uuid";
import {
  MEDICATION_FREQUENCIES,
  MEDICATION_STATUS,
  type Medication,
} from "../../db/models";
import {
  getMedications,
  upsertMedication,
  deleteMedication,
} from "../../db/storage";
import { refillNeeded } from "../../engine/formulas";
import { ChipGroup } from "../common/ChipGroup";
import { Card } from "../common/Card";
import { Field, Input } from "../common/FormElements";
import { Button } from "../common/Button";
import { ConfirmModal } from "../common/ConfirmModal";

export function MedicationList() {
  const [meds, setMeds] = useState<Medication[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Medication>>({
    medication_name: "",
    dosage: null,
    frequency: "Once daily",
    started_taking: null,
    with_food: false,
    status: "Active",
    side_effects: [],
    last_refilled_date: null,
    runs_out: null,
  });

  const load = async () => setMeds(await getMedications());
  useEffect(() => { load(); }, []);

  const update = <K extends keyof Medication>(key: K, value: Medication[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const save = async () => {
    const now = new Date().toISOString();
    const entry: Medication = {
      id: editingId || uuid(),
      medication_name: form.medication_name ?? "",
      dosage: form.dosage ?? null,
      frequency: (form.frequency as any) ?? "Once daily",
      started_taking: form.started_taking ?? null,
      with_food: form.with_food ?? false,
      status: (form.status as any) ?? "Active",
      side_effects: (form.side_effects as any) ?? [],
      last_refilled_date: form.last_refilled_date ?? null,
      runs_out: form.runs_out ?? null,
      created_at: form.created_at || now,
    };
    await upsertMedication(entry);
    await load();
    resetForm();
  };

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm({
      medication_name: "",
      dosage: null,
      frequency: "Once daily",
      started_taking: null,
      with_food: false,
      status: "Active",
      side_effects: [],
      last_refilled_date: null,
      runs_out: null,
    });
  };

  const edit = (m: Medication) => {
    setForm(m);
    setEditingId(m.id);
    setShowForm(true);
  };

  const remove = async (id: string) => {
    setDeleteTarget(id);
  };

  const confirmDelete = async () => {
    if (deleteTarget) {
      await deleteMedication(deleteTarget);
      await load();
      setDeleteTarget(null);
    }
  };

  return (
    <div style={{ padding: "20px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 500, color: "var(--c-primary-pink)" }}>
          Medications
        </h2>
        <Button onClick={() => { resetForm(); setShowForm(true); }}>+ New</Button>
      </div>

      {showForm && (
        <Card title={editingId ? "Edit Medication" : "New Medication"} accent>
          <Field label="Medication name">
            <Input
              value={form.medication_name ?? ""}
              onChange={(e) => update("medication_name", e.target.value)}
              placeholder="e.g. Propranolol"
            />
          </Field>
          <Field label="Dosage">
            <Input
              value={form.dosage ?? ""}
              onChange={(e) => update("dosage", e.target.value || null)}
              placeholder="e.g. 25mg"
            />
          </Field>
          <Field label="Frequency">
            <ChipGroup
              options={MEDICATION_FREQUENCIES}
              selected={form.frequency ?? "Once daily"}
              onChange={(v) => update("frequency", v as any)}
            />
          </Field>
          <Field label="Status">
            <ChipGroup
              options={MEDICATION_STATUS}
              selected={form.status ?? "Active"}
              onChange={(v) => update("status", v as any)}
            />
          </Field>
          <Field label="With food?">
            <button
              type="button"
              aria-pressed={!!form.with_food}
              onClick={() => update("with_food", !form.with_food)}
              style={{
                padding: "8px 14px",
                borderRadius: "var(--radius)",
                border: form.with_food ? "1px solid var(--c-green)" : "1px solid var(--c-border)",
                backgroundColor: form.with_food ? "var(--c-green)" : "var(--c-bg-input)",
                color: form.with_food ? "var(--c-black)" : "var(--c-text-secondary)",
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              {form.with_food ? "Yes" : "No"}
            </button>
          </Field>
          <Field label="Started taking">
            <Input
              type="date"
              value={form.started_taking ?? ""}
              onChange={(e) => update("started_taking", e.target.value || null)}
            />
          </Field>
          <Field label="Runs out">
            <Input
              type="date"
              value={form.runs_out ?? ""}
              onChange={(e) => update("runs_out", e.target.value || null)}
            />
          </Field>
          <Field label="Last refilled">
            <Input
              type="date"
              value={form.last_refilled_date ?? ""}
              onChange={(e) => update("last_refilled_date", e.target.value || null)}
            />
          </Field>
          <div style={{ display: "flex", gap: "8px" }}>
            <Button onClick={save}>{editingId ? "Update" : "Add"}</Button>
            <Button variant="ghost" onClick={resetForm}>Cancel</Button>
          </div>
        </Card>
      )}

      {meds.map((m) => {
        const refill = refillNeeded(m.runs_out);
        const isRefillAlert = refill !== "OK" && refill !== "No run-out date set.";
        return (
          <Card key={m.id} accent={isRefillAlert}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: "15px", fontWeight: 500, color: "var(--c-text)" }}>
                  {m.medication_name} {m.dosage ? `-- ${m.dosage}` : ""}
                </div>
                <div style={{ fontSize: "12px", color: "var(--c-text-secondary)", marginTop: "2px" }}>
                  {m.frequency} | {m.status} | {m.with_food ? "With Food" : "No food requirement"}
                </div>
                {isRefillAlert && (
                  <div
                    style={{
                      marginTop: "4px",
                      padding: "3px 8px",
                      borderRadius: "var(--radius)",
                      border: "1px solid var(--c-alert-red)",
                      backgroundColor: "var(--c-alert-red)",
                      color: "var(--c-white)",
                      fontSize: "11px",
                      fontWeight: 500,
                      display: "inline-block",
                    }}
                  >
                    {refill}
                  </div>
                )}
              </div>
              <div style={{ display: "flex", gap: "4px" }}>
                <button
                  onClick={() => edit(m)}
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
                  onClick={() => remove(m.id)}
                aria-label={`Delete medication "${m.medication_name}"`}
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

      {meds.length === 0 && !showForm && (
        <p style={{ color: "var(--c-text-muted)", textAlign: "center", marginTop: "40px" }}>
          No medications tracked yet. Tap "+ New" to add one.
        </p>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete Medication?"
        message="This will permanently remove this medication entry."
        confirmLabel="Delete"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
