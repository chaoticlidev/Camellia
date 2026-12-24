import { useState, useEffect } from "react";
import { v4 as uuid } from "uuid";
import {
  ENERGY_LEVELS,
  SLEEP_QUALITY,
  PAIN_LEVELS,
  MOODS,
  DAILY_STATES,
  DAILY_SYMPTOMS,
  type DailyLog,
} from "../../db/models";
import {
  getDailyLogByDate,
  getDailyLogs,
  upsertDailyLog,
  deleteDailyLog,
} from "../../db/storage";
import { ChipGroup } from "../common/ChipGroup";
import { Card } from "../common/Card";
import { Field, Input, TextArea } from "../common/FormElements";
import { Button } from "../common/Button";
import { ConfirmModal } from "../common/ConfirmModal";
import { todaysGuidance } from "../../engine/formulas";

export function DailyLogForm() {
  const today = new Date().toISOString().split("T")[0];
  const [showHistory, setShowHistory] = useState(false);
  const [historyLogs, setHistoryLogs] = useState<DailyLog[]>([]);
  // Incremental rendering for long histories (1000+ entries stay fast).
  const HISTORY_PAGE_SIZE = 50;
  const [historyVisibleCount, setHistoryVisibleCount] = useState(HISTORY_PAGE_SIZE);
  const [editingLog, setEditingLog] = useState<DailyLog | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const [log, setLog] = useState<DailyLog>({
    id: "",
    date: today,
    energy: "Normal Level of Energy",
    meds_taken: false,
    sleep_hours: null,
    sleep_quality: null,
    pain: "No Pain",
    symptoms: [],
    mood: "I am Okay",
    daily_state: "Baseline",
    entry_status: "Logged",
    notes: null,
    created_at: "",
    updated_at: "",
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getDailyLogByDate(today).then((existing) => {
      if (existing) setLog(existing);
    });
  }, [today]);

  const loadHistory = async () => {
    const all = await getDailyLogs();
    setHistoryLogs(all);
  };

  useEffect(() => {
    if (showHistory) {
      setHistoryVisibleCount(HISTORY_PAGE_SIZE);
      loadHistory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showHistory]);

  const update = <K extends keyof DailyLog>(key: K, value: DailyLog[K]) => {
    setLog((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const save = async () => {
    const now = new Date().toISOString();
    const toSave: DailyLog = {
      ...log,
      id: log.id || uuid(),
      date: log.date || today,
      energy: log.energy || "Normal Level of Energy",
      meds_taken: log.meds_taken ?? false,
      sleep_hours: log.sleep_hours ?? null,
      sleep_quality: log.sleep_quality ?? null,
      pain: log.pain || "No Pain",
      symptoms: log.symptoms ?? [],
      mood: log.mood || "I am Okay",
      daily_state: log.daily_state || "Baseline",
      // A manual save through this form is a human-reviewed entry, even
      // when it started as an MIA auto-generated placeholder.
      entry_status: "Logged",
      notes: log.notes ?? "",
      created_at: log.created_at || now,
      updated_at: now,
    };
    await upsertDailyLog(toSave);
    setLog(toSave);
    setSaved(true);
    setEditingLog(null);
    setShowHistory(false);
    window.dispatchEvent(new Event("database-updated"));
  };

  const handleEdit = (entry: DailyLog) => {
    setEditingLog(entry);
    setLog(entry);
    setShowHistory(false);
    setSaved(false);
  };

  const handleDelete = async () => {
    if (deleteTarget) {
      await deleteDailyLog(deleteTarget);
      await loadHistory();
      setDeleteTarget(null);
    }
  };

  const startNew = () => {
    setEditingLog(null);
    setLog({
      id: "",
      date: today,
      energy: "Normal Level of Energy",
      meds_taken: false,
      sleep_hours: null,
      sleep_quality: null,
      pain: "No Pain",
      symptoms: [],
      mood: "I am Okay",
      daily_state: "Baseline",
      entry_status: "Logged",
      notes: null,
      created_at: "",
      updated_at: "",
    });
    setShowHistory(false);
    setSaved(false);
  };

  return (
    <div style={{ padding: "20px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 500, color: "var(--c-primary-pink)" }}>
          Daily Log
        </h2>
        <div style={{ display: "flex", gap: "8px" }}>
          <Button variant="ghost" onClick={() => { setShowHistory(!showHistory); if (!showHistory) loadHistory(); }}>
            {showHistory ? "New Entry" : "History"}
          </Button>
          {!showHistory && !editingLog && (
            <Button variant="ghost" onClick={startNew}>New</Button>
          )}
        </div>
      </div>

      {showHistory ? (
        /* History View */
        <div>
          <p style={{ fontSize: "13px", color: "var(--c-text-secondary)", marginBottom: "12px" }}>
            {historyLogs.length} entries logged.
          </p>
          {historyLogs.slice(0, historyVisibleCount).map((entry) => (
            <Card key={entry.id}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: "15px", fontWeight: 500, color: "var(--c-text)", display: "flex", alignItems: "center", gap: "8px" }}>
                    {entry.date}
                    {entry.entry_status === "Auto-Generated" && (
                      <span className="badge-warning">Auto-Generated</span>
                    )}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--c-text-secondary)", marginTop: "4px" }}>
                    Energy: {entry.energy} | Pain: {entry.pain} | Mood: {entry.mood}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--c-text-secondary)", marginTop: "2px" }}>
                    State: {entry.daily_state} | Sleep: {entry.sleep_hours ?? "n/a"}h ({entry.sleep_quality ?? "not rated"})
                  </div>
                  {entry.notes && (
                    <div style={{ fontSize: "11px", color: "var(--c-text-muted)", marginTop: "4px", fontStyle: "italic" }}>
                      {entry.notes}
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", gap: "4px" }}>
                  <button
                    onClick={() => handleEdit(entry)}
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
                    onClick={() => setDeleteTarget(entry.id)}
                aria-label={`Delete daily log entry for ${entry.date}`}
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
          {historyLogs.length === 0 && (
            <p style={{ color: "var(--c-text-muted)", textAlign: "center", marginTop: "40px" }}>
              No entries logged yet.
            </p>
          )}
          {historyLogs.length > historyVisibleCount && (
            <div style={{ textAlign: "center", marginTop: "12px" }}>
              <Button
                variant="ghost"
                onClick={() => setHistoryVisibleCount((c) => c + HISTORY_PAGE_SIZE)}
              >
                Show more ({historyLogs.length - historyVisibleCount} remaining)
              </Button>
            </div>
          )}
        </div>
      ) : (
        /* Form View */
        <>
          <p style={{ fontSize: "13px", color: "var(--c-text-secondary)", marginBottom: "16px" }}>
            {editingLog ? `Editing: ${editingLog.date}` : today}
          </p>

          <Card title="Energy">
            <ChipGroup
              options={ENERGY_LEVELS}
              selected={log.energy}
              onChange={(v) => update("energy", v as any)}
            />
          </Card>

          <Card title="Pain">
            <ChipGroup
              options={PAIN_LEVELS}
              selected={log.pain}
              onChange={(v) => update("pain", v as any)}
            />
          </Card>

          <Card title="Mood">
            <ChipGroup
              options={MOODS}
              selected={log.mood}
              onChange={(v) => update("mood", v as any)}
            />
          </Card>

          <Card title="Daily State">
            <ChipGroup
              options={DAILY_STATES}
              selected={log.daily_state}
              onChange={(v) => update("daily_state", v as any)}
            />
          </Card>

          <Card title="Symptoms Today">
            <ChipGroup
              options={DAILY_SYMPTOMS}
              selected={log.symptoms ?? []}
              onChange={(v) => update("symptoms", v as any)}
              multi
            />
          </Card>

          <Card title="Sleep">
            <Field label="Hours of sleep">
              <Input
                type="number"
                min="0"
                max="24"
                step="0.5"
                placeholder="e.g. 7.5"
                value={log.sleep_hours ?? ""}
                onChange={(e) =>
                  update(
                    "sleep_hours",
                    e.target.value ? parseFloat(e.target.value) : null,
                  )
                }
              />
            </Field>
            <Field label="Sleep quality">
              <ChipGroup
                options={SLEEP_QUALITY}
                selected={log.sleep_quality ?? ""}
                onChange={(v) => update("sleep_quality", v as any || null)}
              />
            </Field>
          </Card>

          <Card title="Medications Taken">
            <button
              type="button"
              aria-pressed={log.meds_taken}
              onClick={() => update("meds_taken", !log.meds_taken)}
              style={{
                padding: "10px 16px",
                borderRadius: "var(--radius)",
                border: log.meds_taken
                  ? "1px solid var(--c-green)"
                  : "1px solid var(--c-border)",
                backgroundColor: log.meds_taken ? "var(--c-green)" : "var(--c-bg-input)",
                color: log.meds_taken ? "var(--c-black)" : "var(--c-text-secondary)",
                fontSize: "14px",
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              {log.meds_taken ? "Meds Taken" : "Not Taken"}
            </button>
          </Card>

          <Card title="Notes">
            <TextArea
              aria-label="Daily log notes"
              placeholder="Any additional notes for today..."
              value={log.notes ?? ""}
              onChange={(e) => update("notes", e.target.value || null)}
            />
          </Card>

          {/* Guidance */}
          <div
            style={{
              backgroundColor: "var(--c-bg-card)",
              border: "1px solid var(--c-border)",
              borderRadius: "var(--radius-lg)",
              padding: "12px 16px",
              marginBottom: "12px",
              fontSize: "13px",
              color: "var(--c-text-secondary)",
              fontStyle: "italic",
            }}
          >
            {todaysGuidance(log.energy, log.pain, log.mood, log.daily_state)}
          </div>

          <div style={{ display: "flex", gap: "8px", marginBottom: "20px" }}>
            <Button onClick={save}>
              {saved ? "Saved" : editingLog ? "Update Entry" : "Save Entry"}
            </Button>
            {editingLog && (
              <Button variant="ghost" onClick={startNew}>Cancel</Button>
            )}
          </div>

          {saved && (
            <p style={{ color: "var(--c-green)", fontSize: "13px", marginBottom: "12px" }}>
              Entry saved successfully.
            </p>
          )}
        </>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete Entry?"
        message="This will permanently remove this daily log entry."
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
