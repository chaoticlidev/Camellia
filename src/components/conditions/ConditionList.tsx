import { useState, useEffect } from "react";
import { v4 as uuid } from "uuid";
import {
  BODY_SYSTEM_CATEGORIES,
  CONDITION_STATUS,
  type Condition,
} from "../../db/models";
import { getConditions, upsertCondition, deleteCondition } from "../../db/storage";
import { ChipGroup } from "../common/ChipGroup";
import { Card } from "../common/Card";
import { Field, Input } from "../common/FormElements";
import { Button } from "../common/Button";
import { ConfirmModal } from "../common/ConfirmModal";

export function ConditionList() {
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Condition>>({
    condition_name: "",
    diagnostic_code: null,
    date_diagnosed: null,
    health_status: "Active",
    category: "Multi Category",
  });

  const load = async () => setConditions(await getConditions());
  useEffect(() => { load(); }, []);

  const update = <K extends keyof Condition>(key: K, value: Condition[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const save = async () => {
    const now = new Date().toISOString();
    const entry: Condition = {
      id: editingId || uuid(),
      condition_name: form.condition_name ?? "",
      diagnostic_code: form.diagnostic_code ?? null,
      date_diagnosed: form.date_diagnosed ?? null,
      health_status: (form.health_status as any) ?? "Active",
      category: (form.category as any) ?? "Multi Category",
      created_at: form.created_at || now,
    };
    await upsertCondition(entry);
    await load();
    resetForm();
  };

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm({
      condition_name: "",
      diagnostic_code: null,
      date_diagnosed: null,
      health_status: "Active",
      category: "Multi Category",
    });
  };

  const edit = (c: Condition) => {
    setForm(c);
    setEditingId(c.id);
    setShowForm(true);
  };

  const remove = async (id: string) => {
    setDeleteTarget(id);
  };

  const confirmDelete = async () => {
    if (deleteTarget) {
      await deleteCondition(deleteTarget);
      await load();
      setDeleteTarget(null);
    }
  };

  return (
    <div style={{ padding: "20px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 500, color: "var(--c-primary-pink)" }}>
          Conditions
        </h2>
        <Button onClick={() => { resetForm(); setShowForm(true); }}>+ New</Button>
      </div>

      {showForm && (
        <Card title={editingId ? "Edit Condition" : "New Condition"} accent>
          <Field label="Condition name">
            <Input
              value={form.condition_name ?? ""}
              onChange={(e) => update("condition_name", e.target.value)}
              placeholder="e.g. POTS"
            />
          </Field>
          <Field label="Diagnostic code (ICD-10)">
            <Input
              value={form.diagnostic_code ?? ""}
              onChange={(e) => update("diagnostic_code", e.target.value || null)}
              placeholder="e.g. G90.3"
            />
          </Field>
          <Field label="Date diagnosed">
            <Input
              type="date"
              value={form.date_diagnosed ?? ""}
              onChange={(e) => update("date_diagnosed", e.target.value || null)}
            />
          </Field>
          <Field label="Health status">
            <ChipGroup
              options={CONDITION_STATUS}
              selected={form.health_status ?? "Active"}
              onChange={(v) => update("health_status", v as any)}
            />
          </Field>
          <Field label="Category">
            <ChipGroup
              options={BODY_SYSTEM_CATEGORIES}
              selected={form.category ?? "Multi Category"}
              onChange={(v) => update("category", v as any)}
            />
          </Field>
          <div style={{ display: "flex", gap: "8px" }}>
            <Button onClick={save}>{editingId ? "Update" : "Add"}</Button>
            <Button variant="ghost" onClick={resetForm}>Cancel</Button>
          </div>
        </Card>
      )}

      {conditions.map((c) => (
        <Card key={c.id}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: "15px", fontWeight: 500, color: "var(--c-text)" }}>
                {c.condition_name}
              </div>
              <div style={{ fontSize: "12px", color: "var(--c-text-secondary)", marginTop: "2px" }}>
                {c.category} | {c.health_status}
              </div>
              {c.diagnostic_code && (
                <div style={{ fontSize: "11px", color: "var(--c-text-muted)", marginTop: "2px" }}>
                  ICD-10: {c.diagnostic_code}
                </div>
              )}
              {c.date_diagnosed && (
                <div style={{ fontSize: "11px", color: "var(--c-text-muted)" }}>
                  Diagnosed: {c.date_diagnosed}
                </div>
              )}
            </div>
            <div style={{ display: "flex", gap: "4px" }}>
              <button
                onClick={() => edit(c)}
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
                onClick={() => remove(c.id)}
                aria-label={`Delete condition "${c.condition_name}"`}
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

      {conditions.length === 0 && !showForm && (
        <p style={{ color: "var(--c-text-muted)", textAlign: "center", marginTop: "40px" }}>
          No conditions tracked yet. Tap "+ New" to add one.
        </p>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete Condition?"
        message="This will permanently remove this condition and all its data."
        confirmLabel="Delete"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
