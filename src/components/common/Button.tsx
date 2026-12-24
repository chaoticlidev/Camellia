/**
 * Button variants from the Y2K design system (spec 6.2).
 * Styles live in global.css (.btn-primary/.btn-danger/.btn-ghost) so hover
 * and press states are identical across all three color modes.
 */
import React from "react";
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "danger" | "ghost";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    { variant = "primary", className, style, type = "button", ...props },
    ref,
  ) {
    const variantClass =
      variant === "danger"
        ? "btn-danger"
        : variant === "ghost"
          ? "btn-ghost"
          : "btn-primary";

    return (
      <button
        {...props}
        ref={ref}
        type={type}
        className={[variantClass, className ?? ""].filter(Boolean).join(" ")}
        style={style}
      />
    );
  },
);
