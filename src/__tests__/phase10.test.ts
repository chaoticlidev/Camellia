/**
 * Phase 10 tests: boredom suggestion filtering/selection, RSS article id
 * stability, and presence of the new schema tables. RSS parsing itself is
 * covered by the Rust unit tests in src-tauri/src/rss_reader.rs.
 */
import { describe, it, expect } from "vitest";
import {
  DEFAULT_ACTIVITIES,
  filterActivities,
  suggestActivity,
  energyRank,
  painRank,
  normalizeActivityText,
  isDuplicateActivity,
} from "../engine/boredom";
import { rssArticleId } from "../db/storage";
import { SCHEMA_SQL } from "../db/schema";

describe("boredom energy/pain ranks", () => {
  it("ranks energy levels low to high", () => {
    expect(energyRank("Low Energy All Day")).toBe(1);
    expect(energyRank("Normal to Low Energy")).toBe(2);
    expect(energyRank("Normal Level of Energy")).toBe(3);
    expect(energyRank("High Energy")).toBe(4);
    expect(energyRank(null)).toBe(3);
    expect(energyRank("bogus")).toBe(3);
  });

  it("ranks pain levels none to severe", () => {
    expect(painRank("No Pain")).toBe(1);
    expect(painRank("Barely Any Pain")).toBe(2);
    expect(painRank("Noticeable Pain")).toBe(3);
    expect(painRank("Limiting Pain")).toBe(4);
    expect(painRank("Severe Pain")).toBe(5);
    expect(painRank(null)).toBe(1);
  });
});

describe("boredom filtering", () => {
  it("low-energy severe-pain days get only low/any activities", () => {
    const pool = filterActivities(DEFAULT_ACTIVITIES, "Low Energy All Day", "Severe Pain");
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.every((a) => a.energy === "low" && a.pain === "any")).toBe(true);
  });

  it("high-energy no-pain days get everything", () => {
    const pool = filterActivities(DEFAULT_ACTIVITIES, "High Energy", "No Pain");
    expect(pool.length).toBe(DEFAULT_ACTIVITIES.length);
  });

  it("noticeable pain excludes avoid-all activities", () => {
    const pool = filterActivities(DEFAULT_ACTIVITIES, "High Energy", "Noticeable Pain");
    expect(pool.every((a) => a.pain !== "avoid-all")).toBe(true);
    expect(pool.some((a) => a.pain === "avoid-severe")).toBe(true);
  });

  it("no log today defaults to a normal-energy pool", () => {
    const pool = filterActivities(DEFAULT_ACTIVITIES, null, null);
    // medium+high energy allowed at default rank 3, no-pain allows all pain tiers
    expect(pool.some((a) => a.energy === "high")).toBe(true);
    expect(pool.length).toBe(DEFAULT_ACTIVITIES.length);
  });
});

describe("suggestActivity", () => {
  it("is deterministic with an injected rng", () => {
    const pool = filterActivities(DEFAULT_ACTIVITIES, "High Energy", "No Pain");
    const first = suggestActivity(DEFAULT_ACTIVITIES, "High Energy", "No Pain", null, () => 0);
    expect(first?.id).toBe(pool[0].id);
    const last = suggestActivity(DEFAULT_ACTIVITIES, "High Energy", "No Pain", null, () => 0.999);
    expect(last?.id).toBe(pool[pool.length - 1].id);
  });

  it("never immediately repeats the excluded activity when alternatives exist", () => {
    for (let i = 0; i < 50; i++) {
      const pick = suggestActivity(
        DEFAULT_ACTIVITIES,
        "Low Energy All Day",
        "Severe Pain",
        "make-warm-drink", // a low/any activity in the filtered pool
      );
      expect(pick?.id).not.toBe("make-warm-drink");
    }
  });

  it("returns null when nothing fits", () => {
    const impossible = [
      { id: "x", text: "Run a marathon", category: "Movement", energy: "high" as const, pain: "avoid-all" as const },
    ];
    expect(suggestActivity(impossible, "Low Energy All Day", "Severe Pain")).toBeNull();
  });
});

describe("activity duplicate detection", () => {
  it("normalizes case, punctuation, and whitespace", () => {
    expect(normalizeActivityText("  Make a Warm Drink! ")).toBe("make a warm drink");
    expect(normalizeActivityText("Tidy   up...")).toBe("tidy up");
  });

  it("flags duplicates against defaults and customs", () => {
    expect(isDuplicateActivity("make a warm drink and sit somewhere comfortable for five minutes.", DEFAULT_ACTIVITIES)).toBe(true);
    expect(isDuplicateActivity("Make a warm drink and sit somewhere comfortable for five minutes", DEFAULT_ACTIVITIES)).toBe(true);
    expect(isDuplicateActivity("something entirely new", DEFAULT_ACTIVITIES)).toBe(false);
    expect(isDuplicateActivity("   ", DEFAULT_ACTIVITIES)).toBe(false);
  });
});

describe("rssArticleId", () => {
  it("is stable for the same link and differs across links", () => {
    expect(rssArticleId("https://example.com/a")).toBe(rssArticleId("https://example.com/a"));
    expect(rssArticleId("https://example.com/a")).not.toBe(rssArticleId("https://example.com/b"));
    expect(rssArticleId("https://example.com/a")).toMatch(/^rss-[0-9a-f]+$/);
  });
});

describe("Phase 10 schema", () => {
  it("defines resources, rss_articles, and app_settings tables", () => {
    for (const table of ["resources", "rss_articles", "app_settings"]) {
      expect(SCHEMA_SQL).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
    expect(SCHEMA_SQL).toContain("idx_resources_category");
    expect(SCHEMA_SQL).toContain("idx_rss_articles_feed");
  });
});
