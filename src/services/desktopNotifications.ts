/**
 * Desktop OS notifications (Phase 11, Step 11.2), via the Tauri
 * notification plugin. Opt-in from Settings (default off); when enabled
 * and permission is granted, reminder/MIA toasts also fire a native
 * notification. The in-app toast always shows regardless — OS delivery
 * is a best-effort enhancement, never the only channel.
 *
 * A short audio cue (ding) for reminders is a noted future addition
 * (see Camellia SESSION - Public.md), intentionally not bundled here.
 */
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import { isTauriRuntime } from "./journalFiles";
import { SETTING_KEYS, persistSetting } from "./appSettings";

const PREF_KEY = SETTING_KEYS.desktopNotifications;

export function isDesktopNotificationsEnabled(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) === "true";
  } catch {
    return false;
  }
}

export async function setDesktopNotificationsEnabled(on: boolean): Promise<boolean> {
  persistSetting(PREF_KEY, String(on));
  if (on && isTauriRuntime()) {
    const permission = await requestPermission();
    return permission === "granted";
  }
  return on;
}

export async function notifyDesktop(title: string, body: string): Promise<void> {
  if (!isTauriRuntime() || !isDesktopNotificationsEnabled()) return;
  try {
    if (await isPermissionGranted()) {
      sendNotification({ title, body });
    }
  } catch {
    // OS notification failure must never break the in-app toast path.
  }
}
