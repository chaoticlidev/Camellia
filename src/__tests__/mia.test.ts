/**
 * Phase 8 MIA engine tests.
 *
 * checkInactivity takes an explicit `now`, so every case is deterministic
 * in any timezone: timestamps are built with the local-time Date
 * constructor and the engine reads local hours from the same `now`.
 */
import { describe, it, expect, vi } from "vitest";
import {
  checkInactivity,
  createAutoLogEntry,
  createAutoLogEntryForDate,
  findBackfillDates,
  addDaysYmd,
  sanitizeMIAConfig,
  getMIAConfig,
  DEFAULT_MIA_SETTINGS,
  MIA_ENTRY_STATUS,
  MIA_BACKFILL_LIMIT,
} from "../engine/mia";

const H = 60 * 60 * 1000;

/** Local-time timestamp for 2026-12-21 at the given hour. */
function at(hour: number, minute = 0): number {
  return new Date(2026, 11, 21, hour, minute, 0, 0).getTime();
}

describe("checkInactivity threshold", () => {
  it("does not fire below the threshold", () => {
    expect(checkInactivity(at(10), 12, 23, 7, at(10) + 11 * H)).toBe(false);
  });

  it("fires at exactly the threshold outside exempt hours", () => {
    // Last activity 22:00 previous day is 12h before 10:00; 22 is outside 23-7.
    const last = new Date(2026, 11, 20, 22, 0, 0, 0).getTime();
    expect(checkInactivity(last, 12, 23, 7, at(10))).toBe(true);
  });

  it("fires after the threshold outside exempt hours", () => {
    const last = new Date(2026, 11, 20, 8, 0, 0, 0).getTime();
    expect(checkInactivity(last, 12, 23, 7, at(10))).toBe(true);
  });
});

describe("checkInactivity exempt (sleep) hours", () => {
  const lastYesterdayMorning = new Date(2026, 11, 20, 8, 0, 0, 0).getTime();

  it("blocks firing at 23:00, 02:00, and 06:59 in an overnight 23-7 window", () => {
    expect(checkInactivity(lastYesterdayMorning, 12, 23, 7, at(23))).toBe(false);
    expect(checkInactivity(lastYesterdayMorning, 12, 23, 7, at(2))).toBe(false);
    expect(checkInactivity(lastYesterdayMorning, 12, 23, 7, at(6, 59))).toBe(false);
  });

  it("fires at 07:00 when the overnight window ends (half-open)", () => {
    expect(checkInactivity(lastYesterdayMorning, 12, 23, 7, at(7))).toBe(true);
  });

  it("supports same-day windows (1-5)", () => {
    const last = new Date(2026, 11, 20, 10, 0, 0, 0).getTime();
    expect(checkInactivity(last, 12, 1, 5, at(2))).toBe(false);
    expect(checkInactivity(last, 12, 1, 5, at(10))).toBe(true);
    expect(checkInactivity(last, 12, 1, 5, at(5))).toBe(true);
  });

  it("treats start == end as no exemption", () => {
    const last = new Date(2026, 11, 20, 8, 0, 0, 0).getTime();
    expect(checkInactivity(last, 12, 3, 3, at(3))).toBe(true);
  });
});

describe("checkInactivity invalid inputs never fire", () => {
  it("rejects corrupt last-activity timestamps", () => {
    expect(checkInactivity(NaN, 12, 23, 7, at(10))).toBe(false);
    expect(checkInactivity(0, 12, 23, 7, at(10))).toBe(false);
    expect(checkInactivity(-5, 12, 23, 7, at(10))).toBe(false);
    expect(checkInactivity(Infinity, 1, 23, 7, at(10))).toBe(false);
  });

  it("rejects non-positive or corrupt thresholds", () => {
    const last = at(10) - 100 * H;
    expect(checkInactivity(last, 0, 23, 7, at(10))).toBe(false);
    expect(checkInactivity(last, -3, 23, 7, at(10))).toBe(false);
    expect(checkInactivity(last, NaN, 23, 7, at(10))).toBe(false);
  });

  it("rejects a now earlier than the last activity (clock skew)", () => {
    expect(checkInactivity(at(10), 1, 23, 7, at(9))).toBe(false);
  });
});

describe("sanitizeMIAConfig", () => {
  it("returns defaults for null/undefined/empty input", () => {
    expect(sanitizeMIAConfig(null)).toEqual(DEFAULT_MIA_SETTINGS);
    expect(sanitizeMIAConfig(undefined)).toEqual(DEFAULT_MIA_SETTINGS);
    expect(sanitizeMIAConfig({})).toEqual(DEFAULT_MIA_SETTINGS);
  });

  it("clamps threshold to 1..72 and hours to 0..23", () => {
    expect(
      sanitizeMIAConfig({ inactivityThresholdHours: 999 }).inactivityThresholdHours,
    ).toBe(72);
    expect(
      sanitizeMIAConfig({ inactivityThresholdHours: -5 }).inactivityThresholdHours,
    ).toBe(1);
    expect(
      sanitizeMIAConfig({ inactivityThresholdHours: NaN }).inactivityThresholdHours,
    ).toBe(DEFAULT_MIA_SETTINGS.inactivityThresholdHours);
    expect(sanitizeMIAConfig({ exemptHoursStart: 99 }).exemptHoursStart).toBe(23);
    expect(sanitizeMIAConfig({ exemptHoursEnd: -1 }).exemptHoursEnd).toBe(0);
  });

  it("falls back to defaults for unknown enum values", () => {
    const out = sanitizeMIAConfig({
      autoLogState: "Bogus State",
      autoLogEnergy: "Infinite Energy",
      autoLogPain: "Ouch",
    });
    expect(out.autoLogState).toBe(DEFAULT_MIA_SETTINGS.autoLogState);
    expect(out.autoLogEnergy).toBe(DEFAULT_MIA_SETTINGS.autoLogEnergy);
    expect(out.autoLogPain).toBe(DEFAULT_MIA_SETTINGS.autoLogPain);
  });

  it("passes valid values through unchanged", () => {
    const valid = {
      enabled: true,
      inactivityThresholdHours: 8,
      autoLogState: "Recovery",
      autoLogEnergy: "Low Energy All Day",
      autoLogPain: "Severe Pain",
      notifyOnAutoLog: false,
      exemptHoursStart: 22,
      exemptHoursEnd: 6,
    };
    expect(sanitizeMIAConfig(valid)).toEqual(valid);
  });

  it("falls back for non-boolean toggles", () => {
    const out = sanitizeMIAConfig({
      enabled: "yes" as unknown as boolean,
      notifyOnAutoLog: 1 as unknown as boolean,
    });
    expect(out.enabled).toBe(DEFAULT_MIA_SETTINGS.enabled);
    expect(out.notifyOnAutoLog).toBe(DEFAULT_MIA_SETTINGS.notifyOnAutoLog);
  });
});

describe("getMIAConfig storage handling", () => {
  it("returns defaults when storage is unavailable", () => {
    // Node test env has no localStorage; getMIAConfig must not throw.
    expect(getMIAConfig()).toEqual(DEFAULT_MIA_SETTINGS);
  });

  it("returns defaults for corrupt JSON in storage", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => "{not json",
      setItem: vi.fn(),
    });
    try {
      expect(getMIAConfig()).toEqual(DEFAULT_MIA_SETTINGS);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("sanitizes stored values on read", () => {
    vi.stubGlobal("localStorage", {
      getItem: () =>
        JSON.stringify({ enabled: true, inactivityThresholdHours: 5000, exemptHoursStart: 42 }),
      setItem: vi.fn(),
    });
    try {
      const config = getMIAConfig();
      expect(config.enabled).toBe(true);
      expect(config.inactivityThresholdHours).toBe(72);
      expect(config.exemptHoursStart).toBe(23);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("findBackfillDates", () => {
  const dec = (day: number, hour = 12) =>
    new Date(Date.UTC(2026, 11, day, hour)).getTime();

  it("returns every missed full day between last activity and today", () => {
    // Active Dec 1, today Dec 5 -> missed Dec 2, 3, 4 (today excluded)
    expect(findBackfillDates(dec(1), new Set(), "2026-12-05", dec(5))).toEqual([
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
    ]);
  });

  it("skips dates that already have entries", () => {
    expect(
      findBackfillDates(dec(1), new Set(["2026-12-03"]), "2026-12-05", dec(5)),
    ).toEqual(["2026-12-02", "2026-12-04"]);
  });

  it("returns nothing when activity was yesterday or today", () => {
    expect(findBackfillDates(dec(4), new Set(), "2026-12-05", dec(5))).toEqual([]);
    expect(findBackfillDates(dec(5), new Set(), "2026-12-05", dec(5))).toEqual([]);
  });

  it("caps at the most recent MIA_BACKFILL_LIMIT days", () => {
    const last = new Date(Date.UTC(2026, 0, 1)).getTime(); // Jan 1
    const result = findBackfillDates(last, new Set(), "2026-12-05", dec(5));
    expect(result).toHaveLength(MIA_BACKFILL_LIMIT);
    expect(result[result.length - 1]).toBe("2026-12-04");
    expect(result[0]).toBe(addDaysYmd("2026-12-04", -(MIA_BACKFILL_LIMIT - 1)));
  });

  it("respects an explicit cap", () => {
    expect(findBackfillDates(dec(1), new Set(), "2026-12-05", dec(5), 2)).toEqual([
      "2026-12-03",
      "2026-12-04",
    ]);
  });

  it("returns nothing for corrupt timestamps or clock skew", () => {
    expect(findBackfillDates(NaN, new Set(), "2026-12-05", dec(5))).toEqual([]);
    expect(findBackfillDates(0, new Set(), "2026-12-05", dec(5))).toEqual([]);
    expect(findBackfillDates(dec(5), new Set(), "2026-12-05", dec(4))).toEqual([]);
  });

  it("addDaysYmd crosses month and year boundaries", () => {
    expect(addDaysYmd("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysYmd("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("createAutoLogEntryForDate", () => {
  it("creates a marked entry dated in the past with backfill notes", () => {
    const now = new Date("2026-12-05T10:00:00.000Z");
    const entry = createAutoLogEntryForDate("2026-12-03", undefined, now);
    expect(entry.date).toBe("2026-12-03");
    expect(entry.entry_status).toBe("Auto-Generated");
    expect(entry.notes).toContain("backfill a missed day");
    expect(entry.daily_state).toBe(DEFAULT_MIA_SETTINGS.autoLogState);
  });
});

describe("createAutoLogEntry", () => {
  const fixedNow = new Date("2026-12-21T10:00:00.000Z");

  it("marks the entry Auto-Generated with the MIA note and config values", () => {
    const entry = createAutoLogEntry(
      {
        ...DEFAULT_MIA_SETTINGS,
        enabled: true,
        autoLogState: "Recovery",
        autoLogEnergy: "Low Energy All Day",
        autoLogPain: "Severe Pain",
      },
      fixedNow,
    );
    expect(entry.entry_status).toBe(MIA_ENTRY_STATUS);
    expect(entry.entry_status).toBe("Auto-Generated");
    expect(entry.notes).toContain("automatically generated by the MIA protocol");
    expect(entry.daily_state).toBe("Recovery");
    expect(entry.energy).toBe("Low Energy All Day");
    expect(entry.pain).toBe("Severe Pain");
    expect(entry.date).toBe("2026-12-21");
    expect(entry.sleep_hours).toBeNull();
    expect(entry.sleep_quality).toBeNull();
    expect(entry.symptoms).toEqual([]);
    expect(entry.id).toBeTruthy();
  });

  it("falls back to safe enum defaults for corrupt config values", () => {
    const entry = createAutoLogEntry(
      {
        ...DEFAULT_MIA_SETTINGS,
        autoLogState: "Nonsense",
        autoLogEnergy: "Nonsense",
        autoLogPain: "Nonsense",
      },
      fixedNow,
    );
    expect(entry.daily_state).toBe(DEFAULT_MIA_SETTINGS.autoLogState);
    expect(entry.energy).toBe(DEFAULT_MIA_SETTINGS.autoLogEnergy);
    expect(entry.pain).toBe(DEFAULT_MIA_SETTINGS.autoLogPain);
  });
});
