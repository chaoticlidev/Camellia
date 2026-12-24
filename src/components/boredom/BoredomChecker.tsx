/**
 * Boredom Checker (Phase 10, Step 10.3): random activity suggestions from
 * a curated list, filtered by today's energy/pain from the Daily Log.
 * No AI and no API calls — pure randomization over local data. Users can
 * add/remove their own activities (persisted in DB-backed settings).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { v4 as uuid } from "uuid";
import type { DailyLog } from "../../db/models";
import { getDailyLogByDate } from "../../db/storage";
import {
  DEFAULT_ACTIVITIES,
  suggestActivity,
  isDuplicateActivity,
  type BoredomActivity,
} from "../../engine/boredom";
import {
  SETTING_KEYS,
  loadSetting,
  persistSetting,
} from "../../services/appSettings";
import { Card } from "../common/Card";
import { Button } from "../common/Button";
import { Input } from "../common/FormElements";
import { Icon } from "../common/Icon";

function parseCustomActivities(raw: string | null): BoredomActivity[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (a): a is BoredomActivity =>
        !!a &&
        typeof a === "object" &&
        typeof (a as BoredomActivity).id === "string" &&
        typeof (a as BoredomActivity).text === "string" &&
        (a as BoredomActivity).text.trim().length > 0,
    );
  } catch {
    return [];
  }
}

export function BoredomChecker() {
  const [todayLog, setTodayLog] = useState<DailyLog | null>(null);
  const [customActivities, setCustomActivities] = useState<BoredomActivity[]>([]);
  const [hiddenDefaultIds, setHiddenDefaultIds] = useState<string[]>([]);
  const [current, setCurrent] = useState<BoredomActivity | null>(null);
  const [newActivityText, setNewActivityText] = useState("");
  const [duplicateWarning, setDuplicateWarning] = useState(false);

  useEffect(() => {
    const today = new Date().toISOString().split("T")[0];
    void getDailyLogByDate(today).then(setTodayLog);
    void loadSetting(SETTING_KEYS.boredomCustom).then((raw) => {
      setCustomActivities(parseCustomActivities(raw));
    });
    void loadSetting(SETTING_KEYS.boredomHidden).then((raw) => {
      try {
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];
        if (Array.isArray(parsed)) {
          setHiddenDefaultIds(parsed.filter((x): x is string => typeof x === "string"));
        }
      } catch {
        setHiddenDefaultIds([]);
      }
    });
  }, []);

  const visibleDefaults = useMemo(
    () => DEFAULT_ACTIVITIES.filter((a) => !hiddenDefaultIds.includes(a.id)),
    [hiddenDefaultIds],
  );

  const allActivities = useMemo(
    () => [...visibleDefaults, ...customActivities],
    [visibleDefaults, customActivities],
  );

  const suggest = useCallback(() => {
    const next = suggestActivity(
      allActivities,
      todayLog?.energy ?? null,
      todayLog?.pain ?? null,
      current?.id ?? null,
    );
    setCurrent(next);
  }, [allActivities, todayLog, current]);

  // First suggestion on mount so the card is never empty.
  useEffect(() => {
    if (!current) suggest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddCustom = () => {
    const text = newActivityText.trim();
    if (!text) return;
    if (isDuplicateActivity(text, allActivities)) {
      setDuplicateWarning(true);
      return;
    }
    setDuplicateWarning(false);
    const next: BoredomActivity[] = [
      ...customActivities,
      {
        id: uuid(),
        text,
        category: "Mine",
        energy: "low",
        pain: "any",
        custom: true,
      },
    ];
    setCustomActivities(next);
    persistSetting(SETTING_KEYS.boredomCustom, JSON.stringify(next));
    setNewActivityText("");
  };

  const handleRemoveCustom = (id: string) => {
    const next = customActivities.filter((a) => a.id !== id);
    setCustomActivities(next);
    persistSetting(SETTING_KEYS.boredomCustom, JSON.stringify(next));
    if (current?.id === id) setCurrent(null);
  };

  const handleHideDefault = (id: string) => {
    const next = [...hiddenDefaultIds, id];
    setHiddenDefaultIds(next);
    persistSetting(SETTING_KEYS.boredomHidden, JSON.stringify(next));
    if (current?.id === id) setCurrent(null);
  };

  const handleRestoreDefaults = () => {
    setHiddenDefaultIds([]);
    persistSetting(SETTING_KEYS.boredomHidden, JSON.stringify([]));
  };

  return (
    <div style={{ padding: "20px 16px" }}>
      <h2 className="page-title">Boredom Checker</h2>

      <Card>
        <p style={{ fontSize: "13px", color: "var(--text-tertiary)", marginBottom: "16px", lineHeight: 1.5 }}>
          {todayLog
            ? `Based on today's log — ${todayLog.energy}, ${todayLog.pain}. Suggestions are matched to your energy and pain.`
            : "No daily log for today yet — showing a general mix. Log today first for suggestions matched to your energy and pain."}
        </p>

        <div
          className="card-enter"
          key={current?.id ?? "none"}
          style={{
            textAlign: "center",
            padding: "24px 16px",
            borderRadius: "var(--radius-xl)",
            background: "var(--carousel-2)",
            color: "var(--carousel-2-text)",
            marginBottom: "16px",
          }}
          role="status"
          aria-live="polite"
        >
          <div style={{ display: "flex", justifyContent: "center", marginBottom: "10px" }}>
            <Icon name="boredom" size={36} />
          </div>
          <p style={{ fontSize: "18px", fontWeight: 500, lineHeight: 1.4 }}>
            {current?.text ?? "Nothing fits today — rest is a valid activity too."}
          </p>
          {current && (
            <p style={{ fontSize: "11px", marginTop: "8px", opacity: 0.8 }}>
              {current.category}
              {current.custom ? " | Yours" : ""}
            </p>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "center" }}>
          <Button onClick={suggest}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
              <Icon name="boredom" size={16} />
              {current ? "Another one" : "Suggest something"}
            </span>
          </Button>
        </div>
      </Card>

      <Card title="Your own ideas">
        <p style={{ fontSize: "13px", color: "var(--text-tertiary)", marginBottom: "12px", lineHeight: 1.5 }}>
          Custom ideas you add join the suggestion pool (treated as
          low-energy, any-pain) and stay on this device.
        </p>
        <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
          <Input
            placeholder="e.g. Make a paper airplane fleet"
            value={newActivityText}
            onChange={(e) => setNewActivityText(e.target.value)}
            aria-label="New custom activity"
            style={{ flex: 1 }}
          />
          <Button variant="ghost" onClick={handleAddCustom}>
            Add
          </Button>
        </div>
        {duplicateWarning && (
          <p role="alert" style={{ fontSize: "12px", color: "var(--status-warning)", marginBottom: "12px" }}>
            That suggestion is already in the list.
          </p>
        )}
        {customActivities.length === 0 ? (
          <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>
            No custom ideas yet — the built-in list has {DEFAULT_ACTIVITIES.length} suggestions.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            {customActivities.map((a) => (
              <div
                key={a.id}
                style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "var(--text-tertiary)" }}
              >
                <span style={{ flex: 1 }}>{a.text}</span>
                <button
                  onClick={() => handleRemoveCustom(a.id)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--text-muted)",
                    cursor: "pointer",
                    fontSize: "14px",
                    padding: "6px",
                    minHeight: "32px",
                    minWidth: "32px",
                    fontFamily: "inherit",
                  }}
                  aria-label={`Remove custom activity "${a.text}"`}
                >
                  x
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="All built-in suggestions">
        <p style={{ fontSize: "13px", color: "var(--text-tertiary)", marginBottom: "12px", lineHeight: 1.5 }}>
          The {DEFAULT_ACTIVITIES.length} built-in ideas. Remove any you
          do not like — you can restore them anytime.
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          {visibleDefaults.map((a) => (
            <div
              key={a.id}
              style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "var(--text-tertiary)" }}
            >
              <span style={{ flex: 1 }}>
                {a.text}{" "}
                <span style={{ color: "var(--text-muted)", fontSize: "11px" }}>
                  {a.category} · {a.energy}
                </span>
              </span>
              <button
                onClick={() => handleHideDefault(a.id)}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--text-muted)",
                  cursor: "pointer",
                  fontSize: "14px",
                  padding: "6px",
                  minHeight: "32px",
                  minWidth: "32px",
                  fontFamily: "inherit",
                }}
                aria-label={`Remove built-in suggestion "${a.text}"`}
              >
                x
              </button>
            </div>
          ))}
        </div>
        {hiddenDefaultIds.length > 0 && (
          <div style={{ marginTop: "12px" }}>
            <p style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "8px" }}>
              {hiddenDefaultIds.length} built-in suggestion(s) removed.
            </p>
            <Button variant="ghost" onClick={handleRestoreDefaults}>
              Restore removed suggestions
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
