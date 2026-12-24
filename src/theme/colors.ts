/**
 * Camellia theme constants (Y2K Design System v1.0).
 *
 * Canonical palette lives in `tokens.css` as CSS custom properties scoped
 * per color mode. These constants reference those variables so TypeScript
 * call sites stay mode-aware instead of hardcoding hex values. The legacy
 * key names are retained for compatibility with older imports.
 *
 * Dark mode is the root/default theme. All borders are complete on all
 * sides. Font weights are 400 and 500 only.
 */

export const COLORS = {
  primaryPink: "var(--text-primary)",
  white: "#FFFFFF",
  accentPink: "var(--brand-pink)",
  warmAccent: "var(--accent-warm)",
  alertRed: "var(--status-danger)",
  black: "#000000",
  green: "var(--status-success)",

  // Derived dark-theme surface colors (now mode-aware via tokens.css)
  bgDark: "var(--page-bg)",
  bgCard: "var(--card-bg-start)",
  bgInput: "var(--card-bg-end)",
  bgHover: "var(--border-hover)",
  borderDark: "var(--border-default)",
  textPrimary: "var(--text-primary)",
  textSecondary: "var(--text-tertiary)",
  textMuted: "var(--text-muted)",
} as const;

export const BORDER = {
  complete: `1px solid ${COLORS.borderDark}`,
  accent: `1px solid ${COLORS.accentPink}`,
  primary: `1px solid ${COLORS.primaryPink}`,
  danger: `1px solid ${COLORS.alertRed}`,
} as const;

/** Card border-radius token (spec: radius-2xl). Cards are never below 10px. */
export const RADIUS = "var(--radius-2xl)";

export const THEME = {
  colors: COLORS,
  border: BORDER,
  radius: RADIUS,
  dark: {
    bg: COLORS.bgDark,
    card: COLORS.bgCard,
    input: COLORS.bgInput,
    hover: COLORS.bgHover,
    text: COLORS.textPrimary,
    textSecondary: COLORS.textSecondary,
    textMuted: COLORS.textMuted,
  },
} as const;

export type CamelliaTheme = typeof THEME;
