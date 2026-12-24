import { useState, useEffect } from "react";
import type { Reminder } from "../../db/models";
import { getReminders, upsertReminder, deleteReminder } from "../../db/storage";
import { Card } from "../common/Card";
import { Button } from "../common/Button";
import { Input } from "../common/FormElements";
import { ConfirmModal } from "../common/ConfirmModal";
import { ReminderForm } from "./ReminderForm";

export function ReminderList() {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const loadReminders = async () => {
    const all = await getReminders();
    setReminders(all);
  };

  useEffect(() => {
    loadReminders();
    const handler = () => loadReminders();
    window.addEventListener("database-updated", handler);
    return () => window.removeEventListener("database-updated", handler);
  }, []);

  const handleToggle = async (reminder: Reminder) => {
    await upsertReminder({ ...reminder, enabled: !reminder.enabled });
    await loadReminders();
  };

  const handleEdit = (reminder: Reminder) => {
    setEditingReminder(reminder);
    setShowForm(true);
  };

  const handleDelete = async () => {
    if (deleteTarget) {
      await deleteReminder(deleteTarget);
      await loadReminders();
      setDeleteTarget(null);
    }
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const now = new Date();
  const filtered = filter
    ? reminders.filter((r) => r.title.toLowerCase().includes(filter.toLowerCase()))
    : reminders;
  const upcoming = filtered.filter((r) => r.enabled && new Date(r.reminder_at) >= now);
  const past = filtered.filter((r) => new Date(r.reminder_at) < now);
  const disabled = filtered.filter((r) => !r.enabled);

  return (
    <div style={{ padding: "20px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 500, color: "var(--c-primary-pink)" }}>
          Reminders
        </h2>
        <Button onClick={() => { setEditingReminder(null); setShowForm(true); }}>+ New</Button>
      </div>

      <p style={{ fontSize: "13px", color: "var(--c-text-secondary)", marginBottom: "12px" }}>
        In-app toast notifications. OS push notifications will be available when
        Camellia is packaged as a desktop app.
      </p>

      {!showForm && reminders.length > 0 && (
        <div style={{ marginBottom: "12px" }}>
          <Input
            aria-label="Search reminders"
            placeholder="Search reminders..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
      )}

      {showForm ? (
        <ReminderForm
          editingReminder={editingReminder}
          onSaved={() => { setShowForm(false); setEditingReminder(null); loadReminders(); }}
          onCancel={() => { setShowForm(false); setEditingReminder(null); }}
        />
      ) : (
        <>
          {upcoming.length > 0 && (
            <Card title="Upcoming">
              {upcoming.map((r) => (
                <div
                  key={r.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "8px 0",
                    border: "1px solid var(--c-border)", marginBottom: "-1px",
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--c-text)" }}>
                      {r.title}
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--c-text-muted)", marginTop: "2px" }}>
                      {formatDate(r.reminder_at)} | {r.reminder_type}
                      {r.repeat !== "None" && ` | ${r.repeat}`}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "4px" }}>
                    <button
                      aria-pressed={r.enabled}
                      aria-label={`Reminder "${r.title}"`}
                      onClick={() => handleToggle(r)}
                      style={{
                        padding: "2px 6px",
                        fontSize: "10px",
                        border: "1px solid var(--c-border)",
                        borderRadius: "var(--radius)",
                        backgroundColor: "var(--c-bg-input)",
                        color: "var(--c-text-secondary)",
                        cursor: "pointer",
                      }}
                    >
                      On
                    </button>
                    <button
                      onClick={() => handleEdit(r)}
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--c-accent-pink)",
                        cursor: "pointer",
                        fontSize: "11px",
                        padding: "2px 4px",
                      }}
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => setDeleteTarget(r.id)}
                aria-label={`Delete reminder "${r.title}"`}
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--c-text-muted)",
                        cursor: "pointer",
                        fontSize: "14px",
                        padding: "2px 4px",
                      }}
                    >
                      x
                    </button>
                  </div>
                </div>
              ))}
            </Card>
          )}

          {disabled.length > 0 && (
            <Card title="Disabled">
              {disabled.map((r) => (
                <div
                  key={r.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "8px 0",
                    border: "1px solid var(--c-border)", marginBottom: "-1px",
                    opacity: 0.6,
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: "13px", color: "var(--c-text)" }}>
                      {r.title}
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--c-text-muted)" }}>
                      {formatDate(r.reminder_at)} | {r.reminder_type}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "4px" }}>
                    <button
                      aria-pressed={r.enabled}
                      aria-label={`Reminder "${r.title}"`}
                      onClick={() => handleToggle(r)}
                      style={{
                        padding: "2px 6px",
                        fontSize: "10px",
                        border: "1px solid var(--c-border)",
                        borderRadius: "var(--radius)",
                        backgroundColor: "var(--c-bg-input)",
                        color: "var(--c-text-secondary)",
                        cursor: "pointer",
                      }}
                    >
                      Off
                    </button>
                    <button
                      onClick={() => setDeleteTarget(r.id)}
                aria-label={`Delete reminder "${r.title}"`}
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--c-text-muted)",
                        cursor: "pointer",
                        fontSize: "14px",
                        padding: "2px 4px",
                      }}
                    >
                      x
                    </button>
                  </div>
                </div>
              ))}
            </Card>
          )}

          {past.length > 0 && (
            <Card title="Past">
              {past.slice(0, 10).map((r) => (
                <div
                  key={r.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "8px 0",
                    border: "1px solid var(--c-border)", marginBottom: "-1px",
                    opacity: 0.5,
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: "13px", color: "var(--c-text)" }}>
                      {r.title}
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--c-text-muted)" }}>
                      {formatDate(r.reminder_at)} | {r.reminder_type}
                    </div>
                  </div>
                  <button
                    onClick={() => setDeleteTarget(r.id)}
                aria-label={`Delete reminder "${r.title}"`}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--c-text-muted)",
                      cursor: "pointer",
                      fontSize: "14px",
                      padding: "2px 4px",
                    }}
                  >
                    x
                  </button>
                </div>
              ))}
            </Card>
          )}

          {reminders.length === 0 && (
            <p style={{ color: "var(--c-text-muted)", textAlign: "center", marginTop: "40px" }}>
              No reminders yet. Tap "+ New" to create one.
            </p>
          )}
        </>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete Reminder?"
        message="This will permanently remove this reminder."
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
