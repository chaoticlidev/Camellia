import { useState, useEffect } from "react";
import { v4 as uuid } from "uuid";
import {
  PROVIDER_TYPES,
  PROVIDER_SPECIALTIES,
  PROVIDER_STATUS,
  type HealthProvider,
} from "../../db/models";
import { getProviders, upsertProvider, deleteProvider } from "../../db/storage";
import { ChipGroup } from "../common/ChipGroup";
import { Card } from "../common/Card";
import { Field, Input, TextArea } from "../common/FormElements";
import { Button } from "../common/Button";
import { ConfirmModal } from "../common/ConfirmModal";
import { Icon } from "../common/Icon";

export function ProviderList() {
  const [providers, setProviders] = useState<HealthProvider[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<HealthProvider>>({
    provider_name: "",
    type: "Primary Care",
    specialties: [],
    status: "Currently Seeing",
    address: null,
    phone: null,
    rating_score: null,
    last_visit_date: null,
    next_appt: null,
    notes: null,
  });

  const load = async () => setProviders(await getProviders());
  useEffect(() => { load(); }, []);

  const update = <K extends keyof HealthProvider>(key: K, value: HealthProvider[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const save = async () => {
    const now = new Date().toISOString();
    const entry: HealthProvider = {
      id: editingId || uuid(),
      provider_name: form.provider_name ?? "",
      type: (form.type as any) ?? "Primary Care",
      specialties: (form.specialties as any) ?? [],
      status: (form.status as any) ?? "Currently Seeing",
      address: form.address ?? null,
      phone: form.phone ?? null,
      rating_score: form.rating_score ?? null,
      last_visit_date: form.last_visit_date ?? null,
      next_appt: form.next_appt ?? null,
      notes: form.notes ?? null,
      created_at: form.created_at || now,
    };
    await upsertProvider(entry);
    await load();
    resetForm();
  };

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm({
      provider_name: "",
      type: "Primary Care",
      specialties: [],
      status: "Currently Seeing",
      address: null,
      phone: null,
      rating_score: null,
      last_visit_date: null,
      next_appt: null,
      notes: null,
    });
  };

  const edit = (p: HealthProvider) => {
    setForm(p);
    setEditingId(p.id);
    setShowForm(true);
  };

  const remove = async (id: string) => {
    setDeleteTarget(id);
  };

  const confirmDelete = async () => {
    if (deleteTarget) {
      await deleteProvider(deleteTarget);
      await load();
      setDeleteTarget(null);
    }
  };

  const renderStars = (score: number | null) => {
    if (!score) return "Not rated";
    const filled = Math.max(0, Math.min(5, Math.round(score)));
    return (
      <span
        role="img"
        aria-label={`Rated ${filled} of 5`}
        style={{ display: "inline-flex", gap: "2px" }}
      >
        {Array.from({ length: 5 }, (_, i) => (
          <Icon
            key={i}
            name="star"
            size={14}
            filled={i < filled}
            color="var(--accent-warm)"
          />
        ))}
      </span>
    );
  };

  return (
    <div style={{ padding: "20px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 500, color: "var(--c-primary-pink)" }}>
          Providers
        </h2>
        <Button onClick={() => { resetForm(); setShowForm(true); }}>+ New</Button>
      </div>

      {showForm && (
        <Card title={editingId ? "Edit Provider" : "New Provider"} accent>
          <Field label="Provider name">
            <Input
              value={form.provider_name ?? ""}
              onChange={(e) => update("provider_name", e.target.value)}
              placeholder="e.g. Dr. Smith"
            />
          </Field>
          <Field label="Type">
            <ChipGroup
              options={PROVIDER_TYPES}
              selected={form.type ?? "Primary Care"}
              onChange={(v) => update("type", v as any)}
            />
          </Field>
          <Field label="Status">
            <ChipGroup
              options={PROVIDER_STATUS}
              selected={form.status ?? "Currently Seeing"}
              onChange={(v) => update("status", v as any)}
            />
          </Field>
          <Field label="Phone">
            <Input
              value={form.phone ?? ""}
              onChange={(e) => update("phone", e.target.value || null)}
              placeholder="e.g. 555-123-4567"
            />
          </Field>
          <Field label="Address">
            <Input
              value={form.address ?? ""}
              onChange={(e) => update("address", e.target.value || null)}
              placeholder="e.g. 123 Main St"
            />
          </Field>
          <Field label="Rating (1-5)">
            <Input
              type="number"
              min="1"
              max="5"
              value={form.rating_score ?? ""}
              onChange={(e) =>
                update("rating_score", e.target.value ? parseInt(e.target.value) : null)
              }
            />
          </Field>
          <Field label="Next appointment">
            <Input
              type="date"
              value={form.next_appt ?? ""}
              onChange={(e) => update("next_appt", e.target.value || null)}
            />
          </Field>
          <Field label="Notes">
            <TextArea
              value={form.notes ?? ""}
              onChange={(e) => update("notes", e.target.value || null)}
              placeholder="Notes about this provider..."
            />
          </Field>
          <div style={{ display: "flex", gap: "8px" }}>
            <Button onClick={save}>{editingId ? "Update" : "Add"}</Button>
            <Button variant="ghost" onClick={resetForm}>Cancel</Button>
          </div>
        </Card>
      )}

      {providers.map((p) => (
        <Card key={p.id}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: "15px", fontWeight: 500, color: "var(--c-text)" }}>
                {p.provider_name}
              </div>
              <div style={{ fontSize: "12px", color: "var(--c-text-secondary)", marginTop: "2px" }}>
                {p.type} | {p.status}
              </div>
              {p.rating_score && (
                <div style={{ fontSize: "12px", color: "var(--c-warm-accent)", marginTop: "4px" }}>
                  {renderStars(p.rating_score)}
                </div>
              )}
              {p.phone && (
                <div style={{ fontSize: "11px", color: "var(--c-text-muted)", marginTop: "2px" }}>
                  {p.phone}
                </div>
              )}
              {p.next_appt && (
                <div style={{ fontSize: "11px", color: "var(--c-accent-pink)", marginTop: "2px" }}>
                  Next: {p.next_appt}
                </div>
              )}
            </div>
            <div style={{ display: "flex", gap: "4px" }}>
              <button
                onClick={() => edit(p)}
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
                onClick={() => remove(p.id)}
                aria-label={`Delete provider "${p.provider_name}"`}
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

      {providers.length === 0 && !showForm && (
        <p style={{ color: "var(--c-text-muted)", textAlign: "center", marginTop: "40px" }}>
          No providers tracked yet. Tap "+ New" to add one.
        </p>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete Provider?"
        message="This will permanently remove this provider and all their data."
        confirmLabel="Delete"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
