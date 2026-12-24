import { useState, useEffect, useRef } from "react";
import type { MIASettings as MIASettingsType } from "../../db/models";
import { getMIAConfig, saveMIAConfig } from "../../engine/mia";
import { DAILY_STATES, ENERGY_LEVELS, PAIN_LEVELS } from "../../db/models";
import { Card } from "../common/Card";
import { Button } from "../common/Button";
import { Field, Input, Select } from "../common/FormElements";

export function MIASettings() {
  const [config, setConfig] = useState<MIASettingsType>(getMIAConfig());
  const [saved, setSaved] = useState(false);
  const savedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setConfig(getMIAConfig());
    return () => {
      if (savedTimeoutRef.current) clearTimeout(savedTimeoutRef.current);
    };
  }, []);

  const handleSave = () => {
    // saveMIAConfig sanitizes (clamps threshold/hours, validates enums).
    saveMIAConfig(config);
    setConfig(getMIAConfig());
    setSaved(true);
    if (savedTimeoutRef.current) clearTimeout(savedTimeoutRef.current);
    savedTimeoutRef.current = setTimeout(() => setSaved(false), 2000);
  };

  const update = <K extends keyof MIASettingsType>(
    key: K,
    value: MIASettingsType[K],
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const hourOptions = Array.from({ length: 24 }, (_, i) => {
    const h = i % 12 === 0 ? 12 : i % 12;
    const suffix = i < 12 ? "AM" : "PM";
    return { value: i, label: `${h}:00 ${suffix}` };
  });

  return (
    <Card title="MIA / Inactivity Protocol">
      <p
        style={{
          fontSize: "13px",
          color: "var(--c-text-secondary)",
          marginBottom: "14px",
          lineHeight: 1.5,
        }}
      >
        When enabled, Camellia will detect extended periods of inactivity and
        automatically generate a daily log entry. This helps maintain your
        tracking streak even on days when you forget to log manually.
      </p>

      <Field label="Enable MIA Protocol">
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            cursor: "pointer",
            fontSize: "14px",
            color: "var(--c-text)",
          }}
        >
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => update("enabled", e.target.checked)}
            style={{
              width: "18px",
              height: "18px",
              accentColor: "var(--c-accent-pink)",
            }}
            aria-label="Enable MIA protocol"
          />
          {config.enabled ? "Enabled" : "Disabled"}
        </label>
      </Field>

      <Field label="Inactivity Threshold (hours)">
        <Input
          type="number"
          min={1}
          max={72}
          value={config.inactivityThresholdHours}
          onChange={(e) =>
            update("inactivityThresholdHours", Number(e.target.value) || 12)
          }
          aria-label="Inactivity threshold in hours"
        />
      </Field>

      <Field label="Auto-Log Daily State">
        <Select
          options={DAILY_STATES}
          value={config.autoLogState}
          onChange={(e) => update("autoLogState", e.target.value)}
          aria-label="Auto-log daily state"
        />
      </Field>

      <Field label="Auto-Log Energy Level">
        <Select
          options={ENERGY_LEVELS}
          value={config.autoLogEnergy}
          onChange={(e) => update("autoLogEnergy", e.target.value)}
          aria-label="Auto-log energy level"
        />
      </Field>

      <Field label="Auto-Log Pain Level">
        <Select
          options={PAIN_LEVELS}
          value={config.autoLogPain}
          onChange={(e) => update("autoLogPain", e.target.value)}
          aria-label="Auto-log pain level"
        />
      </Field>

      <Field label="Notify on Auto-Log">
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            cursor: "pointer",
            fontSize: "14px",
            color: "var(--c-text)",
          }}
        >
          <input
            type="checkbox"
            checked={config.notifyOnAutoLog}
            onChange={(e) => update("notifyOnAutoLog", e.target.checked)}
            style={{
              width: "18px",
              height: "18px",
              accentColor: "var(--c-accent-pink)",
            }}
            aria-label="Notify on auto-log"
          />
          Show notification when auto-logging
        </label>
      </Field>

      <Field label="Exempt Hours Start (sleep hours)">
        <Select
          options={hourOptions}
          value={config.exemptHoursStart}
          onChange={(e) =>
            update("exemptHoursStart", Number(e.target.value))
          }
          aria-label="Exempt hours start"
        />
      </Field>

      <Field label="Exempt Hours End">
        <Select
          options={hourOptions}
          value={config.exemptHoursEnd}
          onChange={(e) =>
            update("exemptHoursEnd", Number(e.target.value))
          }
          aria-label="Exempt hours end"
        />
      </Field>

      <div style={{ marginTop: "16px", display: "flex", alignItems: "center", gap: "10px" }}>
        <Button onClick={handleSave}>
          Save MIA Settings
        </Button>
        {saved && (
          <span
            style={{
              fontSize: "13px",
              color: "var(--c-green)",
            }}
          >
            Saved
          </span>
        )}
      </div>
    </Card>
  );
}
