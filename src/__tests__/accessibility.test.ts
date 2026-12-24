/**
 * WCAG 2.1 AA contrast regression tests for the design tokens.
 *
 * Parses src/theme/tokens.css and asserts that every text/background pair
 * the UI relies on meets 4.5:1 (AA normal text) in all three color modes.
 * Translucent badge backgrounds are composited over the card surface,
 * matching how they actually render. --text-faint is deliberately excluded:
 * it is reserved for decorative hints/dividers with no informational text
 * (verified by code audit; giving it text duties would fail this suite by
 * design intent — do not put informational text on --text-faint).
 */
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

type Rgb = [number, number, number];

function parseThemes(): Record<string, Record<string, string>> {
  const css = fs.readFileSync(
    path.resolve(__dirname, "..", "theme", "tokens.css"),
    "utf-8",
  );
  const themes: Record<string, Record<string, string>> = {};
  for (const name of ["dark", "light", "dark-pink"]) {
    const start = css.indexOf(`[data-theme="${name}"]`);
    const next = css.indexOf("\n:root", start + 1);
    const slice = css.slice(start, next > start ? next : undefined);
    const vars: Record<string, string> = {};
    for (const match of slice.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
      vars[match[1]] = match[2].trim();
    }
    themes[name] = vars;
  }
  return themes;
}

function parseColor(value: string): [Rgb, number] | null {
  const v = value.trim();
  if (v.startsWith("#")) {
    const h = v.slice(1);
    return [
      [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)],
      1,
    ];
  }
  const m = v.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(",").map((x) => parseFloat(x));
    return [[p[0], p[1], p[2]], p[3] ?? 1];
  }
  return null;
}

function compositeOver(fg: [Rgb, number], bg: Rgb): Rgb {
  const [color, alpha] = fg;
  return [0, 1, 2].map((i) => Math.round(color[i] * alpha + bg[i] * (1 - alpha))) as Rgb;
}

function luminance([r, g, b]: Rgb): number {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** Contrast ratio of fgValue over bgValue (bg values are opaque in tokens,
 *  fg may be translucent and is composited over bg). */
function contrast(fgValue: string, bgValue: string): number {
  const fg = parseColor(fgValue);
  const bg = parseColor(bgValue);
  if (!fg || !bg) throw new Error(`unparseable color ${fgValue} / ${bgValue}`);
  const bgRgb = bg[1] < 1 ? compositeOver(bg, [255, 255, 255]) : bg[0];
  const fgRgb = fg[1] < 1 ? compositeOver(fg, bgRgb) : fg[0];
  const l1 = luminance(fgRgb);
  const l2 = luminance(bgRgb);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function gradientStops(value: string): string[] {
  return [...value.matchAll(/#[0-9a-fA-F]{6}/g)].map((m) => m[0]);
}

const themes = parseThemes();
const THEME_NAMES = Object.keys(themes);
const SURFACES = ["--page-bg", "--card-bg-start", "--card-bg-end"] as const;
const BODY_TEXT_TOKENS = [
  "--text-primary",
  "--text-secondary",
  "--text-tertiary",
  "--text-muted",
  "--text-dim",
] as const;

describe("WCAG AA contrast: body text tokens", () => {
  for (const theme of THEME_NAMES) {
    for (const token of BODY_TEXT_TOKENS) {
      for (const surface of SURFACES) {
        it(`${theme}: ${token} on ${surface} >= 4.5`, () => {
          const ratio = contrast(themes[theme][token], themes[theme][surface]);
          expect(
            ratio,
            `${token} (${themes[theme][token]}) on ${surface} (${themes[theme][surface]}) = ${ratio.toFixed(2)}`,
          ).toBeGreaterThanOrEqual(4.5);
        });
      }
    }
  }
});

describe("WCAG AA contrast: brand and status text", () => {
  for (const theme of THEME_NAMES) {
    it(`${theme}: --brand-pink as text on --page-bg >= 4.5`, () => {
      expect(contrast(themes[theme]["--brand-pink"], themes[theme]["--page-bg"])).toBeGreaterThanOrEqual(4.5);
    });
    it(`${theme}: --accent-warm as text on --card-bg-start >= 4.5`, () => {
      expect(contrast(themes[theme]["--accent-warm"], themes[theme]["--card-bg-start"])).toBeGreaterThanOrEqual(4.5);
    });
    for (const status of ["success", "warning", "danger"] as const) {
      it(`${theme}: --status-${status} text on --page-bg >= 4.5`, () => {
        expect(contrast(themes[theme][`--status-${status}`], themes[theme]["--page-bg"])).toBeGreaterThanOrEqual(4.5);
      });
      it(`${theme}: --status-${status} badge (tint over card) >= 4.5`, () => {
        // Badge bg is the translucent tint composited over the card surface.
        const badgeBg = compositeOver(
          parseColor(themes[theme][`--status-${status}-bg`])!,
          parseColor(themes[theme]["--card-bg-start"])![0],
        );
        const fg = parseColor(themes[theme][`--status-${status}`])![0];
        const l1 = luminance(fg);
        const l2 = luminance(badgeBg);
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

describe("WCAG AA contrast: primary buttons and selected chips (white text)", () => {
  for (const theme of THEME_NAMES) {
    for (const stop of ["--cta-bg-start", "--cta-bg-end"] as const) {
      it(`${theme}: white on ${stop} >= 4.5`, () => {
        const token = themes[theme][stop];
        expect(token, `${stop} token must exist in ${theme}`).toBeTruthy();
        expect(contrast("#ffffff", token)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

describe("WCAG AA contrast: scrollbar thumbs (non-text, >= 3.0)", () => {
  for (const theme of THEME_NAMES) {
    for (const surface of SURFACES) {
      it(`${theme}: --scrollbar-thumb on ${surface} >= 3.0`, () => {
        expect(
          contrast(themes[theme]["--scrollbar-thumb"], themes[theme][surface]),
        ).toBeGreaterThanOrEqual(3.0);
      });
    }
    it(`${theme}: --scrollbar-thumb-hover on --page-bg >= 3.0`, () => {
      expect(
        contrast(themes[theme]["--scrollbar-thumb-hover"], themes[theme]["--page-bg"]),
      ).toBeGreaterThanOrEqual(3.0);
    });
  }
});

describe("WCAG AA contrast: carousel gradients (item text on both stops)", () => {
  for (const theme of THEME_NAMES) {
    for (let i = 1; i <= 8; i++) {
      it(`${theme}: pink-${i} text on both gradient stops >= 4.5`, () => {
        const gradient = themes[theme][`--carousel-${i}`];
        const textColor = themes[theme][`--carousel-${i}-text`];
        expect(gradient, `carousel-${i} must exist`).toBeTruthy();
        expect(textColor, `carousel-${i}-text must exist`).toBeTruthy();
        for (const stopHex of gradientStops(gradient)) {
          const ratio = contrast(textColor, stopHex);
          expect(
            ratio,
            `${theme} pink-${i}: ${textColor} on ${stopHex} = ${ratio.toFixed(2)}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  }
});
