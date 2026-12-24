import { useEffect, useRef } from "react";
import {
  getMIAConfig,
  checkInactivity,
  createAutoLogEntry,
  createAutoLogEntryForDate,
  findBackfillDates,
  addDaysYmd,
} from "../engine/mia";
import { upsertDailyLog, getDailyLogByDate, getDailyLogs } from "../db/storage";
import { showToast } from "../components/notifications/ToastContainer";

const CHECK_INTERVAL_MS = 60_000; // 60 seconds
const ACTIVITY_STORAGE_KEY = "camellia-last-activity";

function getLastActivityTimestamp(): number {
  try {
    const stored = localStorage.getItem(ACTIVITY_STORAGE_KEY);
    if (stored) {
      const parsed = Number(stored);
      // Corrupt values (NaN, non-positive, implausible futures) must never
      // read as "inactive forever" and trigger a spurious auto-log.
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= Date.now()) {
        return parsed;
      }
    }
  } catch {
    // Fall through
  }
  return Date.now();
}

function saveLastActivityTimestamp(ts: number): void {
  try {
    localStorage.setItem(ACTIVITY_STORAGE_KEY, String(ts));
  } catch {
    // Storage full or unavailable — ignore
  }
}

let checkInFlight = false;

/**
 * Create auto-log entries for missed past days (silent, capped at the
 * most recent MIA_BACKFILL_LIMIT). Existing manual entries are always
 * skipped — dates are re-checked one by one immediately before writing.
 * Returns the number of entries created.
 */
async function runBackfill(
  lastActivity: number,
  config: ReturnType<typeof getMIAConfig>,
): Promise<number> {
  const now = new Date();
  const today = now.toISOString().split("T")[0];
  const lastDateYmd = new Date(lastActivity).toISOString().split("T")[0];
  const from = addDaysYmd(lastDateYmd, 1);
  const to = addDaysYmd(today, -1);
  if (from > to) return 0;

  const existingLogs = await getDailyLogs(from, to);
  const existingDates = new Set(existingLogs.map((entry) => entry.date));
  const missed = findBackfillDates(lastActivity, existingDates, today, now.getTime());
  if (missed.length === 0) return 0;

  let created = 0;
  for (const date of missed) {
    const existing = await getDailyLogByDate(date);
    if (existing) continue;
    await upsertDailyLog(createAutoLogEntryForDate(date, config, now) as any);
    created++;
  }
  return created;
}

async function runMIACheck(
  lastActivityRef: React.MutableRefObject<number>,
  allowToday: boolean,
): Promise<void> {
  // Interval + visibility checks can overlap; serialize them so the
  // existence check and the notification happen once per crossing.
  if (checkInFlight) return;
  checkInFlight = true;
  try {
    const config = getMIAConfig();
    if (!config.enabled) return;

    const lastActivity = lastActivityRef.current || getLastActivityTimestamp();
    const today = new Date().toISOString().split("T")[0];

    const backfilled = await runBackfill(lastActivity, config);
    if (backfilled > 0) {
      window.dispatchEvent(new Event("database-updated"));
      if (config.notifyOnAutoLog) {
        showToast({
          id: `mia-backfill-${today}`,
          title: "Daily log backfilled",
          message: `MIA auto-generated ${backfilled} missed day${
            backfilled === 1 ? "" : "s"
          }. Open Daily Log history to review or correct them.`,
          type: "warning",
          autoDismissMs: 15000,
        });
      }
    }

    if (!allowToday) return;

    const triggered = checkInactivity(
      lastActivity,
      config.inactivityThresholdHours,
      config.exemptHoursStart,
      config.exemptHoursEnd,
    );

    if (triggered) {
      const existing = await getDailyLogByDate(today);

      // Don't overwrite an existing entry for today
      if (!existing) {
        const entry = createAutoLogEntry(config);
        await upsertDailyLog(entry as any);
        window.dispatchEvent(new Event("database-updated"));
        if (config.notifyOnAutoLog) {
          showToast({
            id: `mia-autolog-${today}`,
            title: "Daily log auto-generated",
            message:
              "MIA created today's entry because of inactivity. Open Daily Log to review or correct it.",
            type: "warning",
            autoDismissMs: 15000,
          });
        }
      }
    }
  } catch (err) {
    console.error("MIA check failed:", err);
  } finally {
    checkInFlight = false;
  }
}

/**
 * Hook that monitors user inactivity and auto-generates daily log entries
 * via the MIA (Missing In Action) protocol.
 *
 * - Tracks user activity via click, keydown, and touchstart events.
 * - Checks inactivity every 60 seconds.
 * - Also checks when the tab becomes visible again (Page Visibility API).
 */
export function useMIACheck(): void {
  const lastActivityRef = useRef(getLastActivityTimestamp());

  useEffect(() => {
    // Record activity on common user interactions. Scroll/wheel count:
    // reading the app is activity, and must not read as absence.
    const activityEvents = ["click", "keydown", "touchstart", "scroll", "wheel"] as const;

    let lastPersistedRef = 0;
    const handleActivity = () => {
      const now = Date.now();
      lastActivityRef.current = now;
      // Scroll/wheel fire in storms; persist at most every 5 seconds while
      // the in-memory timestamp stays exact for the checker.
      if (now - lastPersistedRef > 5000) {
        lastPersistedRef = now;
        saveLastActivityTimestamp(now);
      }
    };

    activityEvents.forEach((event) => {
      window.addEventListener(event, handleActivity, { passive: true });
    });

    // Handle tab visibility changes — check when tab becomes visible
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void runMIACheck(lastActivityRef, true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    // Launch catch-up: backfill missed past days immediately on mount.
    // Today's entry is deliberately not created here — a freshly opened
    // app means the user is present; the interval/visibility checks own
    // the same-day threshold logic.
    void runMIACheck(lastActivityRef, false);

    // Periodic MIA check
    const intervalId = setInterval(() => {
      void runMIACheck(lastActivityRef, true);
    }, CHECK_INTERVAL_MS);

    return () => {
      activityEvents.forEach((event) => {
        window.removeEventListener(event, handleActivity);
      });
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearInterval(intervalId);
    };
  }, []);
}
