import { useAccessibility } from "../accessibility/AccessibilityProvider";
import { Card } from "../common/Card";
import { Field } from "../common/FormElements";
import type { AccessibilitySettings as AccessibilitySettingsType } from "../../db/models";

const FONT_SIZES: AccessibilitySettingsType["fontSize"][] = [
  "small",
  "medium",
  "large",
  "extra-large",
];

export function AccessibilitySettingsPanel() {
  const { settings, updateSettings } = useAccessibility();

  return (
    <Card title="Accessibility">
      <p
        style={{
          fontSize: "13px",
          color: "var(--c-text-secondary)",
          marginBottom: "14px",
          lineHeight: 1.5,
        }}
      >
        Adjust display settings for better readability and comfort.
      </p>

      <Field label="Font Size">
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {FONT_SIZES.map((size) => {
            const active = settings.fontSize === size;
            const percent =
              size === "small"
                ? "90%"
                : size === "medium"
                  ? "100%"
                  : size === "large"
                    ? "125%"
                    : "150%";
            const label = size === "extra-large" ? "XL" : size.charAt(0).toUpperCase() + size.slice(1);
            return (
              <button
                key={size}
                type="button"
                onClick={() => updateSettings({ fontSize: size })}
                style={{
                  padding: "8px 14px",
                  borderRadius: "var(--radius)",
                  border: active
                    ? "1px solid var(--c-accent-pink)"
                    : "1px solid var(--c-border)",
                  backgroundColor: active
                    ? "var(--c-accent-pink)"
                    : "var(--c-bg-input)",
                  color: active ? "var(--c-black)" : "var(--c-text-secondary)",
                  fontSize: "13px",
                  fontWeight: active ? 500 : 400,
                  cursor: "pointer",
                  transition: "all 0.15s",
                }}
                aria-label={`${label} ${percent} font size`}
                aria-pressed={active}
              >
                {label} {percent}
              </button>
            );
          })}
        </div>
      </Field>

      <Field label="High Contrast">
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
            checked={settings.highContrast}
            onChange={(e) => updateSettings({ highContrast: e.target.checked })}
            style={{
              width: "18px",
              height: "18px",
              accentColor: "var(--c-accent-pink)",
            }}
            aria-label="High contrast mode"
          />
          {settings.highContrast ? "Enabled" : "Disabled"}
        </label>
      </Field>

      <Field label="Reduced Motion">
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
            checked={settings.reducedMotion}
            onChange={(e) =>
              updateSettings({ reducedMotion: e.target.checked })
            }
            style={{
              width: "18px",
              height: "18px",
              accentColor: "var(--c-accent-pink)",
            }}
            aria-label="Reduced motion mode"
          />
          {settings.reducedMotion ? "Enabled" : "Disabled"}
        </label>
      </Field>
    </Card>
  );
}
