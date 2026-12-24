/**
 * Durable app settings.
 *
 * Settings (theme, MIA, accessibility, RSS feeds, custom boredom
 * activities) live in the SQLite `app_settings` table so they persist
 * across restarts regardless of webview localStorage behavior (origin
 * splits between browser dev hosts, WebView2 profile quirks). A
 * localStorage mirror under the same keys provides synchronous
 * first-paint values (theme/accessibility providers read it during
 * their initial state) and is refreshed from the DB at startup.
 */
import { deleteAppSetting, getAppSetting, setAppSetting } from "../db/storage";

export const SETTING_KEYS = {
  theme: "camellia-theme",
  mia: "camellia-mia-settings",
  accessibility: "camellia-accessibility-settings",
  rssFeeds: "camellia-rss-feeds",
  boredomCustom: "camellia-boredom-custom",
  boredomHidden: "camellia-boredom-hidden",
  desktopNotifications: "camellia-desktop-notifications",
  medicalDisclaimer: "camellia-medical-disclaimer-acknowledged",
  reminderDing: "camellia-reminder-ding",
  // NOTE: no backup-passphrase key here by design (security audit H2):
  // the passphrase is session-only state in Settings, never persisted
  // to localStorage or the database alongside the backups it protects.
} as const;

/** Legacy key under which the passphrase was briefly persisted (fixed
 *  in the Phase 12 security pass). Cleaned up on startup sync. */
const LEGACY_PASSPHRASE_KEY = "camellia-backup-passphrase";

export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS];

function mirrorToLocalStorage(key: SettingKey, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage unavailable: DB remains the source of truth.
  }
}

/** Write a setting to both the localStorage mirror and the database. */
export function persistSetting(key: SettingKey, value: string): void {
  mirrorToLocalStorage(key, value);
  void setAppSetting(key, value).catch(() => undefined);
}

/** Read a setting straight from the database (and refresh the mirror). */
export async function loadSettingFromDatabase(
  key: SettingKey,
): Promise<string | null> {
  const dbValue = await getAppSetting(key);
  if (dbValue !== null) mirrorToLocalStorage(key, dbValue);
  return dbValue;
}

/** Read a setting: localStorage mirror first (sync), DB as fallback. */
export async function loadSetting(key: SettingKey): Promise<string | null> {
  try {
    const local = localStorage.getItem(key);
    if (local !== null) return local;
  } catch {
    // Fall through to DB
  }
  const dbValue = await getAppSetting(key);
  if (dbValue !== null) mirrorToLocalStorage(key, dbValue);
  return dbValue;
}

/**
 * Startup reconciliation: for every known key, the DB value wins when
 * present (it is origin-independent); otherwise any existing localStorage
 * value is migrated up into the DB. Call once after the database opens.
 */
export async function syncSettingsFromDatabase(): Promise<void> {
  // Purge the legacy plaintext backup passphrase (security audit H2):
  // it must exist nowhere at rest — not in the DB, not in localStorage.
  try {
    await deleteAppSetting(LEGACY_PASSPHRASE_KEY);
  } catch {
    // best-effort
  }
  try {
    localStorage.removeItem(LEGACY_PASSPHRASE_KEY);
  } catch {
    // best-effort
  }
  for (const key of Object.values(SETTING_KEYS)) {
    try {
      const dbValue = await getAppSetting(key);
      if (dbValue !== null) {
        mirrorToLocalStorage(key, dbValue);
        continue;
      }
      const localValue = localStorage.getItem(key);
      if (localValue !== null) {
        await setAppSetting(key, localValue);
      }
    } catch {
      // Best-effort per key; mirrors keep the app working offline.
    }
  }
}
