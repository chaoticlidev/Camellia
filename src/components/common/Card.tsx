import type { ReactNode } from "react";

interface CardProps {
  title?: string;
  children: ReactNode;
  accent?: boolean;
  /** Render as a hoverable/clickable card (lift on hover, spec 7.1). */
  interactive?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export function Card({
  title,
  children,
  accent,
  interactive,
  className,
  style,
}: CardProps) {
  const classes = [
    "card",
    interactive ? "card-interactive" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={classes}
      style={{
        ...(accent ? { borderColor: "var(--border-focus)" } : {}),
        ...style,
      }}
    >
      {title && (
        <h3 className="card-title" style={accent ? { color: "var(--brand-pink)" } : undefined}>
          {title}
        </h3>
      )}
      {children}
    </div>
  );
}
