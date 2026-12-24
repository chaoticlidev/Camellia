/**
 * Hard-rule regression tests.
 *
 * These enforce invariants across the entire source tree:
 *  - No emoji literals in UI strings
 *  - No "Other" category option in any enum
 *  - Dark-mode is the default theme
 *  - User-defined (custom) entry creation is supported
 */

import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

// ---------- Helpers ----------

/** Recursively collect all source files matching a pattern. */
function collectFiles(dir: string, ext: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules") {
      results.push(...collectFiles(full, ext));
    } else if (e.isFile() && e.name.endsWith(ext)) {
      results.push(full);
    }
  }
  return results;
}

// Use src directory
const SRC = path.resolve(__dirname, "..");

// ---------- 1. No emoji in source UI strings ----------

describe("Hard-rule: No emoji in source", () => {
  const tsxFiles = collectFiles(SRC, ".tsx");
  const tsFiles = collectFiles(SRC, ".ts");

  // Unicode ranges: Emoticons (1F600-1F64F), Dingbats (2702-27B0),
  // Miscellaneous Symbols (2600-26FF), Supplemental (1F300-1F5FF, 1F680-1F6FF, 1F900-1F9FF)
  const EMOJI_RE =
    /[\u{1F600}-\u{1F64F}\u{2702}-\u{27B0}\u{2600}-\u{26FF}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{231A}-\u{23FF}]/u;

  it.each([...tsxFiles, ...tsFiles])("contains no emoji: %s", (filePath) => {
    const content = fs.readFileSync(filePath, "utf-8");
    const match = content.match(EMOJI_RE);
    if (match) {
      // Find line number
      const lines = content.split("\n");
      const lineIdx = lines.findIndex((l) => l.includes(match[0]));
      expect(match).toBeFalsy();
    }
  });
});

// ---------- 2. No "Other" in any enum ----------

describe("Hard-rule: No 'Other' category option", () => {
  it("no enum array contains 'Other'", () => {
    // Import all enum-like arrays from models
    // We import dynamically to test at runtime
    const modelsPath = path.resolve(SRC, "db", "models.ts");
    const content = fs.readFileSync(modelsPath, "utf-8");

    // Extract all `export const X = [...]` arrays
    const arrayPattern = /export const \w+ = \[([\s\S]*?)\];/g;
    let match: RegExpExecArray | null;
    let foundOther = false;
    const offenders: string[] = [];

    while ((match = arrayPattern.exec(content)) !== null) {
      const arrContent = match[1];
      // Check for any variant of "Other" as a string literal
      const otherMatch = arrContent.match(/"Other"|'Other'|"OTHER"|'OTHER'|"other"|'other'/);
      if (otherMatch) {
        // Find the const name
        const headerMatch = content.substring(0, match.index).match(/export const (\w+)\s*=\s*\[[^]*$/m);
        const name = headerMatch ? headerMatch[1] : "unknown";
        offenders.push(`${name} contains "${otherMatch[0]}"`);
        foundOther = true;
      }
    }

    expect(offenders, offenders.join("; ")).toHaveLength(0);
  });

  it("schema comment confirms no 'Other' policy", () => {
    const schemaPath = path.resolve(SRC, "db", "schema.ts");
    const content = fs.readFileSync(schemaPath, "utf-8");
    expect(content).toContain('no "Other"');
  });
});

// ---------- 3. Dark-mode is the default theme ----------

describe("Hard-rule: Dark mode is default", () => {
  it("THEME exports a `dark` property as the only variant", () => {
    const colorsPath = path.resolve(SRC, "theme", "colors.ts");
    const content = fs.readFileSync(colorsPath, "utf-8");

    // There should be a `dark:` key and no `light:` key
    expect(content).toContain("dark:");
    // The comment states "Dark mode is the root/default theme"
    expect(content).toContain("Dark mode is the root");
  });

  it("no light theme export exists", () => {
    const colorsPath = path.resolve(SRC, "theme", "colors.ts");
    const content = fs.readFileSync(colorsPath, "utf-8");
    // Ensure no light mode is defined
    expect(content).not.toMatch(/\bexport\s+const\s+.*[Ll]ight/);
    expect(content).not.toMatch(/light\s*:\s*\{/);
  });

  it("default surface color is dark", () => {
    // Y2K design system: palettes live in tokens.css, scoped per color mode.
    // Dark is the root/default theme (spec 3.1, 10.11), so the dark block
    // defines the page background and text colors for the default mode.
    const tokensPath = path.resolve(SRC, "theme", "tokens.css");
    const content = fs.readFileSync(tokensPath, "utf-8");
    const darkBlock = content.split('[data-theme="light"]')[0];
    expect(darkBlock).toContain('[data-theme="dark"]');
    // Default dark now uses the former Dark Pink palette (deep burgundy-
    // black, #140a0e page) per owner direction Dec 2026; the true
    // #73073d palette lives in the dark-pink theme.
    expect(darkBlock).toContain("--page-bg: #140a0e");
    expect(darkBlock).toContain("--text-primary: #fdeef2");
    expect(darkBlock).toContain("--brand-pink: #ff9aa2");

    // The provider defaults to dark and index.html boots in dark mode.
    const providerPath = path.resolve(SRC, "theme", "ThemeProvider.tsx");
    expect(fs.readFileSync(providerPath, "utf-8")).toContain(
      'DEFAULT_THEME: CamelliaThemeName = "dark"',
    );
    const indexPath = path.resolve(SRC, "..", "index.html");
    expect(fs.readFileSync(indexPath, "utf-8")).toContain('data-theme="dark"');
  });
});

// ---------- 4. User-defined (custom) entry creation ----------

describe("Hard-rule: User-defined entries supported", () => {
  it("components accept free-text input for entry names", () => {
    // Check all list/form components have a text <Input> or <TextArea>
    // with a placeholder attribute (indicating free-text entry is supported).
    // Skip FormElements.tsx — it is the shared UI primitives file, not a form itself.
    const componentDir = path.resolve(SRC, "components");
    const files = collectFiles(componentDir, ".tsx");

    const skipFiles = new Set(["FormElements.tsx"]);
    for (const file of files) {
      if (skipFiles.has(path.basename(file))) continue;
      const content = fs.readFileSync(file, "utf-8");

      // Components that create/edit entries should contain <Input with placeholder
      // or <TextArea with placeholder to accept free-text user-defined content
      if (file.includes("List") || file.includes("Form") || file.includes("Tracker")) {
        expect(
          content,
          `${file} should have a placeholder on an input for user-defined entry`,
        ).toMatch(/placeholder=/);
      }
    }
  });

  it("models do not restrict to a closed set of names", () => {
    // Each entity has a `name` or `event_name` or `trigger_event` or `task_name`
    // field that is a free-text string, and no enum restricts it
    const modelsPath = path.resolve(SRC, "db", "models.ts");
    const content = fs.readFileSync(modelsPath, "utf-8");

    // Check that entity name fields are typed as `string`, not as a union/enum
    const namePatterns = [
      "medication_name: string",
      "task_name: string",
      "chronic_symptom: string",
      "condition_name: string",
      "trigger_event: string",
      "provider_name: string",
      "event_name: string",
    ];
    for (const pat of namePatterns) {
      expect(content).toContain(pat);
    }
  });
});

// ---------- 5. Storage layer Tauri IPC detection ----------

describe("Hard-rule: Storage layer detects Tauri IPC", () => {
  it("storage.ts references __TAURI_INTERNALS__ for Tauri detection", () => {
    const storagePath = path.resolve(SRC, "db", "storage.ts");
    const content = fs.readFileSync(storagePath, "utf-8");
    expect(content).toContain("__TAURI_INTERNALS__");
  });

  it("storage.ts imports invoke from @tauri-apps/api/core", () => {
    const storagePath = path.resolve(SRC, "db", "storage.ts");
    const content = fs.readFileSync(storagePath, "utf-8");
    expect(content).toContain('@tauri-apps/api/core');
  });

  it("storage.ts uses invoke for Tauri path", () => {
    const storagePath = path.resolve(SRC, "db", "storage.ts");
    const content = fs.readFileSync(storagePath, "utf-8");
    expect(content).toContain('invoke("query"');
    expect(content).toContain('invoke("execute"');
  });
});
