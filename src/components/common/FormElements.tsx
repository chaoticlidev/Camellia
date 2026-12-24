/**
 * Shared form primitives (spec 6.4). Inputs use the `.input` class from
 * global.css: complete border, 10px radius, brand-pink focus ring.
 * Caller `className`/`style` props are merged after the defaults.
 */
import {
  useId,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
interface FieldProps {
  label: string;
  children: ReactNode;
}

/**
 * Labelled form field with programmatic association (WCAG 1.3.1/4.1.2):
 * generates an id for the control (unless it already has one) and wires
 * the visible <label> via htmlFor, plus aria-labelledby for group
 * controls such as ChipGroup. Single-element children only; composite
 * children render the label unassociated (previous behavior) rather than
 * breaking.
 */
export function Field({ label, children }: FieldProps) {
  const autoId = useId();
  const labelId = `${autoId}-label`;
  let content = children;
  if (isValidElement(children)) {
    const child = children as ReactElement<Record<string, unknown>>;
    content = cloneElement(child, {
      id: (child.props.id as string | undefined) ?? autoId,
      "aria-labelledby":
        (child.props["aria-labelledby"] as string | undefined) ?? labelId,
    } as Record<string, unknown>);
  }
  return (
    <div style={{ marginBottom: "12px" }}>
      <label id={labelId} htmlFor={autoId} className="field-label">
        {label}
      </label>
      {content}
    </div>
  );
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

export function Input({ className, style, ...props }: InputProps) {
  return (
    <input
      {...props}
      className={["input", className ?? ""].filter(Boolean).join(" ")}
      style={style}
    />
  );
}

interface SelectOption {
  value: string | number;
  label: string;
}

type SelectOptionInput = string | SelectOption;

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  options: readonly SelectOptionInput[];
}

function isSelectOption(opt: SelectOptionInput): opt is SelectOption {
  return typeof opt === "object" && opt !== null && "value" in opt;
}

export function Select({ options, className, style, ...props }: SelectProps) {
  return (
    <select
      {...props}
      className={["input", className ?? ""].filter(Boolean).join(" ")}
      style={style}
    >
      {options.map((opt) => {
        const value = isSelectOption(opt) ? opt.value : opt;
        const label = isSelectOption(opt) ? opt.label : opt;
        return (
          <option key={String(value)} value={value}>
            {label}
          </option>
        );
      })}
    </select>
  );
}

interface TextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export function TextArea({ className, style, ...props }: TextAreaProps) {
  return (
    <textarea
      {...props}
      className={["input", className ?? ""].filter(Boolean).join(" ")}
      style={{ resize: "vertical", minHeight: "60px", ...style }}
    />
  );
}
