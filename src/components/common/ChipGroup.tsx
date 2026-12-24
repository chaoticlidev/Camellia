/**
 * Reusable select-chip group for multi-select and single-select fields.
 * Selected chips switch background instantly (no background transition) so
 * rapid toggling stays snappy -- see spec 6.3 and 7.2. Selection is never
 * color-only: selected chips also show a check icon (WCAG 1.4.1).
 */
import { Icon } from "./Icon";

interface ChipGroupProps {
  options: readonly string[];
  selected: string | string[];
  onChange: (value: string | string[]) => void;
  multi?: boolean;
  id?: string;
  "aria-labelledby"?: string;
}

export function ChipGroup({
  options,
  selected,
  onChange,
  multi,
  id,
  "aria-labelledby": ariaLabelledBy,
}: ChipGroupProps) {
  const isSelected = (opt: string) =>
    multi
      ? (selected as string[]).includes(opt)
      : selected === opt;

  const toggle = (opt: string) => {
    if (multi) {
      const arr = selected as string[];
      onChange(
        arr.includes(opt) ? arr.filter((v) => v !== opt) : [...arr, opt],
      );
    } else {
      onChange(opt);
    }
  };

  return (
    <div
      id={id}
      role="group"
      aria-labelledby={ariaLabelledBy}
      style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}
    >
      {options.map((opt) => {
        const active = isSelected(opt);
        return (
          <button
            key={opt}
            type="button"
            className={active ? "chip selected" : "chip"}
            aria-pressed={active}
            onClick={() => toggle(opt)}
            style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}
          >
            {active && <Icon name="check" size={12} strokeWidth={2} />}
            {opt}
          </button>
        );
      })}
    </div>
  );
}
