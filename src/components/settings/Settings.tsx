/**
 * Settings page for Camellia.
 *
 * Provides:
 *  - Export database (download as .db file)
 *  - Clear All Data (irreversible, requires confirmation)
 *  - App information
 */

import { useState, useEffect } from "react";
import { Card } from "../common/Card";
import { Input } from "../common/FormElements";
import { Button } from "../common/Button";
import { ConfirmModal } from "../common/ConfirmModal";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  downloadDatabase,
  clearAllData,
  importDatabaseBytes,
} from "../../db/storage";
import { isTauriRuntime } from "../../services/journalFiles";
import {
  isDesktopNotificationsEnabled,
  setDesktopNotificationsEnabled,
} from "../../services/desktopNotifications";
import {
  isReminderDingEnabled,
  setReminderDingEnabled,
} from "../../services/reminderSound";
import { Icon } from "../common/Icon";
import { MIASettings } from "./MIASettings";
import { AccessibilitySettingsPanel } from "./AccessibilitySettingsPanel";
import {
  useCamelliaTheme,
  type CamelliaThemeName,
} from "../../theme/ThemeProvider";
import { APP_VERSION, APP_LICENSE } from "../../version";

const THEME_OPTIONS: { value: CamelliaThemeName; label: string }[] = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
  { value: "dark-pink", label: "Dark Pink" },
];

export function Settings() {
  const { theme, setTheme } = useCamelliaTheme();
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const [showExportConfirm, setShowExportConfirm] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearMsg, setClearMsg] = useState<string | null>(null);
  const isDesktop = isTauriRuntime();
  const [notificationsOn, setNotificationsOn] = useState(
    isDesktopNotificationsEnabled(),
  );
  const [dataDir, setDataDir] = useState<string | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [backupNeedsReload, setBackupNeedsReload] = useState(false);
  const [backupMsgOk, setBackupMsgOk] = useState(false);
  const [showDataPath, setShowDataPath] = useState(false);
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [lastBackupPath, setLastBackupPath] = useState<string | null>(null);
  const [dragOverBackup, setDragOverBackup] = useState(false);
  const [dingOn, setDingOn] = useState(isReminderDingEnabled());
  // Session-only by design (security audit H2): never persisted to
  // localStorage or the database, where it would sit next to the
  // encrypted backups it protects (incl. cloud-synced folders).
  const [backupPassphrase, setBackupPassphrase] = useState("");

  useEffect(() => {
    if (!isDesktop) return;
    let cancelled = false;
    void invoke<string>("get_data_dir")
      .then((dir) => {
        if (!cancelled) setDataDir(dir);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isDesktop]);

  const handleToggleNotifications = async (on: boolean) => {
    setNotificationsOn(on);
    const granted = await setDesktopNotificationsEnabled(on);
    if (on && !granted) {
      setNotificationsOn(false);
      setBackupMsgOk(false);
      setBackupMsg("Desktop notification permission was not granted.");
    }
  };

  const handlePassphraseChange = (value: string) => {
    // Deliberately NOT persisted (audit H2): entered per export/import.
    setBackupPassphrase(value);
  };

  const runImportPath = async (path: string) => {
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      await invoke("import_backup_zip", {
        zipPath: path,
        passphrase: backupPassphrase.trim() ? backupPassphrase : null,
      });
      setBackupMsgOk(true);
      setBackupMsg("Backup restored. Reload the app to see your data.");
      setBackupNeedsReload(true);
    } catch (err) {
      setBackupMsgOk(false);
      setBackupMsg(
        `Import failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setBackupBusy(false);
    }
  };

  const handleExportBackup = async () => {
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      const path = await invoke<string>("export_backup_zip", {
        passphrase: backupPassphrase.trim() ? backupPassphrase : null,
      });
      setLastBackupPath(path);
      setBackupMsgOk(true);
      setBackupMsg(
        backupPassphrase.trim()
          ? "Encrypted backup saved successfully."
          : "Backup saved successfully.",
      );
    } catch (err) {
      setBackupMsgOk(false);
      setBackupMsg(
        `Backup failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportBackup = async () => {
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      const selected = await openDialog({
        multiple: false,
        defaultPath: dataDir ?? undefined,
        filters: [{ name: "Camellia backup", extensions: ["zip", "age"] }],
      });
      if (!selected || Array.isArray(selected)) return;
      setBackupBusy(false);
      await runImportPath(selected);
    } catch (err) {
      setBackupMsgOk(false);
      setBackupMsg(
        `Import failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setBackupBusy(false);
    }
  };

  // Drag-and-drop import (desktop): drop a .zip/.age backup anywhere on
  // the Backup card. Tauri provides real file paths via webview events.
  useEffect(() => {
    if (!isDesktop) return;
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    void import("@tauri-apps/api/webview")
      .then(async ({ getCurrentWebview }) => {
        const stop = await getCurrentWebview().onDragDropEvent((event) => {
          const payload = event.payload;
          if (payload.type === "enter" || payload.type === "over") {
            setDragOverBackup(true);
          } else if (payload.type === "leave") {
            setDragOverBackup(false);
          } else if (payload.type === "drop") {
            setDragOverBackup(false);
            const path = payload.paths?.[0];
            if (path && (path.endsWith(".zip") || path.endsWith(".age"))) {
              void runImportPath(path);
            }
          }
        });
        if (cancelled) stop();
        else unlisten = stop;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      unlisten?.();
    };
    // runImportPath reads current passphrase state via closure at drop time;
    // re-subscribing on passphrase change keeps it fresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDesktop, backupPassphrase]);

  const handleImportBrowserFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      const ok = await importDatabaseBytes(await file.arrayBuffer());
      if (ok) {
        setBackupMsgOk(true);
        setBackupMsg("Database restored. Reload the app to see your data.");
        setBackupNeedsReload(true);
      } else {
        setBackupMsgOk(false);
        setBackupMsg("Import failed: could not load that database file.");
      }
    } catch (err) {
      setBackupMsgOk(false);
      setBackupMsg(
        `Import failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setBackupBusy(false);
      event.target.value = "";
    }
  };

  const handleExportConfirm = async () => {
    setShowExportConfirm(false);
    setExporting(true);
    setExportMsg(null);
    try {
      await downloadDatabase();
      const filename = `camellia-backup-${new Date().toISOString().split("T")[0]}.db`;
      setExportMsg(
        `Database downloaded as "${filename}". Check your browser's Downloads folder (e.g. ~/Downloads/${filename}).`,
      );
    } catch (err) {
      setExportMsg(
        `Export failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setExporting(false);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    setClearMsg(null);
    try {
      await clearAllData();
      setShowClearConfirm(false);
      setClearMsg("All data cleared. Reload the page to start fresh.");
    } catch (err) {
      setClearMsg(
        `Clear failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setClearing(false);
    }
  };

  return (
    <div style={{ padding: "20px 16px" }}>
      <h2 className="page-title">Settings</h2>

      {/* Appearance (color mode) */}
      <Card title="Appearance">
        <p
          style={{
            fontSize: "13px",
            color: "var(--text-tertiary)",
            marginBottom: "12px",
            lineHeight: 1.5,
          }}
        >
          Dark is the default theme. Light and Dark Pink are opt-in.
        </p>
        <div
          style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}
          role="group"
          aria-label="Color mode"
        >
          {THEME_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={
                theme === option.value ? "chip selected" : "chip"
              }
              aria-pressed={theme === option.value}
              onClick={() => setTheme(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            cursor: "pointer",
            fontSize: "14px",
            color: "var(--text-primary)",
            marginTop: "16px",
          }}
        >
          <input
            type="checkbox"
            checked={notificationsOn}
            onChange={(e) => void handleToggleNotifications(e.target.checked)}
            style={{ width: "18px", height: "18px", accentColor: "var(--brand-pink)" }}
            aria-label="Desktop notifications"
          />
          Desktop notifications for reminders
        </label>
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            cursor: "pointer",
            fontSize: "14px",
            color: "var(--text-primary)",
            marginTop: "10px",
          }}
        >
          <input
            type="checkbox"
            checked={dingOn}
            onChange={(e) => {
              setDingOn(e.target.checked);
              setReminderDingEnabled(e.target.checked);
            }}
            style={{ width: "18px", height: "18px", accentColor: "var(--brand-pink)" }}
            aria-label="Play a ding when a reminder fires"
          />
          Play a ding when a reminder fires
        </label>
        {!isDesktop && (
          <p style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "6px" }}>
            Available in the desktop app. In-app toasts always show.
          </p>
        )}
      </Card>

      {/* Backup & Restore (Tier 2 sync) */}
      <Card title="Backup & Restore">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverBackup(true);
          }}
          onDragLeave={() => setDragOverBackup(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOverBackup(false);
            // Desktop drops are handled by the Tauri webview drag-drop
            // event (real file paths); browser drops use File objects.
            if (!isDesktop) {
              const file = e.dataTransfer.files?.[0];
              if (file) {
                void (async () => {
                  setBackupBusy(true);
                  setBackupMsg(null);
                  try {
                    const ok = await importDatabaseBytes(await file.arrayBuffer());
                    setBackupMsgOk(ok);
                    setBackupMsg(
                      ok
                        ? "Database restored. Reload the app to see your data."
                        : "Import failed: could not load that database file.",
                    );
                    if (ok) setBackupNeedsReload(true);
                  } catch (err) {
                    setBackupMsgOk(false);
                    setBackupMsg(
                      `Import failed: ${err instanceof Error ? err.message : String(err)}`,
                    );
                  } finally {
                    setBackupBusy(false);
                  }
                })();
              }
            }
          }}
          style={
            dragOverBackup
              ? { outline: "2px dashed var(--brand-pink)", outlineOffset: "4px", borderRadius: "var(--radius-lg)" }
              : undefined
          }
        >
        <p
          style={{
            fontSize: "13px",
            color: "var(--text-tertiary)",
            marginBottom: "12px",
            lineHeight: 1.5,
          }}
        >
          {isDesktop
            ? "Export a complete versioned backup (.zip with database, journal Markdown and audio) or restore from one. Backups live in your data folder's backups/ subfolder. You can also drag a backup file onto this card to import it."
            : "Full .zip backups are created in the desktop app. In the browser you can restore a previously exported .db file below."}
        </p>
        {isDesktop && dataDir && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
            <p style={{ fontSize: "12px", color: "var(--text-muted)", wordBreak: "break-all", flex: 1, margin: 0 }}>
              Data folder: {showDataPath ? dataDir : "On this device (path hidden)"}
            </p>
            <Button
              variant="ghost"
              onClick={() => setShowDataPath((v) => !v)}
              aria-label={showDataPath ? "Hide data folder path" : "Show data folder path"}
            >
              {showDataPath ? "Hide" : "Show"}
            </Button>
          </div>
        )}
        {isDesktop && (
          <div style={{ marginBottom: "12px" }}>
            <label className="field-label" htmlFor="backup-passphrase">
              Backup passphrase (optional encryption)
            </label>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <Input
                id="backup-passphrase"
                type={showPassphrase ? "text" : "password"}
                value={backupPassphrase}
                onChange={(e) => handlePassphraseChange(e.target.value)}
                placeholder="Leave blank for a plain .zip backup"
                aria-label="Backup passphrase"
                style={{ flex: 1 }}
              />
              <button
                type="button"
                onClick={() => setShowPassphrase((v) => !v)}
                aria-label={showPassphrase ? "Hide backup passphrase" : "Show backup passphrase"}
                aria-pressed={showPassphrase}
                style={{
                  background: "none",
                  border: "1px solid var(--border-default)",
                  borderRadius: "var(--radius-md)",
                  color: "var(--text-tertiary)",
                  cursor: "pointer",
                  width: "44px",
                  height: "44px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Icon name={showPassphrase ? "eye-off" : "eye"} size={18} />
              </button>
            </div>
            {backupPassphrase && (
              <p
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "11px",
                  color: "var(--status-success)",
                  marginTop: "6px",
                }}
              >
                <Icon name="check" size={12} strokeWidth={2} />
                Passphrase entered for this session (never saved)
              </p>
            )}
            <p style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>
              When set, exports are encrypted (.zip.age) and imports of
              encrypted backups use the same passphrase. It is stored only
              on this device — there is no recovery if you lose it.
            </p>
          </div>
        )}
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {isDesktop ? (
            <>
              <Button onClick={handleExportBackup} disabled={backupBusy}>
                {backupBusy ? "Working..." : "Export Backup (.zip)"}
              </Button>
              <Button variant="ghost" onClick={handleImportBackup} disabled={backupBusy}>
                Import Backup...
              </Button>
              {lastBackupPath && (
                <Button
                  variant="ghost"
                  onClick={() => void runImportPath(lastBackupPath)}
                  disabled={backupBusy}
                  aria-label="Import the most recently exported backup"
                >
                  Import Last Backup
                </Button>
              )}
            </>
          ) : (
            <label className="btn-ghost" style={{ display: "inline-flex", alignItems: "center", cursor: "pointer" }}>
              Import .db Backup
              <input
                type="file"
                accept=".db,application/octet-stream"
                onChange={handleImportBrowserFile}
                style={{ display: "none" }}
                aria-label="Import database file"
              />
            </label>
          )}
          {backupNeedsReload && (
            <Button
              variant="ghost"
              onClick={() => window.location.reload()}
            >
              Reload App
            </Button>
          )}
        </div>
        {backupMsg && (
          <p
            role="status"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "12px",
              color: backupMsgOk ? "var(--status-success)" : "var(--status-danger)",
              marginTop: "10px",
              lineHeight: 1.5,
            }}
          >
            {backupMsgOk && <Icon name="check" size={14} strokeWidth={2} />}
            {backupMsg}
          </p>
        )}
        </div>
      </Card>

      {/* MIA Settings */}
      <MIASettings />

      {/* Accessibility Settings */}
      <AccessibilitySettingsPanel />

      {/* Export */}
      <Card title="Export Data">
        <p
          style={{
            fontSize: "13px",
            color: "var(--c-text-secondary)",
            marginBottom: "12px",
            lineHeight: 1.5,
          }}
        >
          Download a backup of your database as a .db file. Store it somewhere
          safe or import it on another device.
        </p>
        <Button onClick={() => setShowExportConfirm(true)} disabled={exporting}>
          {exporting ? "Exporting..." : "Export Database"}
        </Button>
        {exportMsg && (
          <p
            style={{
              marginTop: "8px",
              fontSize: "12px",
              color: exportMsg.includes("failed")
                ? "var(--c-alert-red)"
                : "var(--c-green)",
            }}
          >
            {exportMsg}
          </p>
        )}
      </Card>

      {/* Clear All Data */}
      <Card title="Danger Zone">
        <p
          style={{
            fontSize: "13px",
            color: "var(--c-text-secondary)",
            marginBottom: "12px",
            lineHeight: 1.5,
          }}
        >
          Permanently delete all health data from this app. This action cannot
          be undone. Export a backup first if you want to keep your data.
        </p>
        <Button variant="danger" onClick={() => setShowClearConfirm(true)}>
          Clear All Data
        </Button>
        {clearMsg && (
          <p
            style={{
              marginTop: "8px",
              fontSize: "12px",
              color: clearMsg.includes("failed")
                ? "var(--c-alert-red)"
                : "var(--c-green)",
            }}
          >
            {clearMsg}
          </p>
        )}
      </Card>

      {/* About */}
      <Card title="About Camellia">
        <p
          style={{
            fontSize: "13px",
            color: "var(--c-text-secondary)",
            lineHeight: 1.5,
          }}
        >
          Camellia is a local-first chronic illness and productivity
          management app. All data is stored on your device. Nothing is
          sent to any server.
        </p>
        <p
          style={{
            fontSize: "12px",
            color: "var(--c-text-muted)",
            marginTop: "8px",
          }}
        >
          Version {APP_VERSION} &middot; License {APP_LICENSE}
        </p>
      </Card>

      <ConfirmModal
        open={showExportConfirm}
        title="Export Database?"
        message="This will download a backup of your Camellia database as a .db file. You can use this to restore your data or import it on another device."
        confirmLabel={exporting ? "Exporting..." : "Yes, Export"}
        onConfirm={handleExportConfirm}
        onCancel={() => setShowExportConfirm(false)}
      />

      <ConfirmModal
        open={showClearConfirm}
        title="Clear All Data?"
        message="This will permanently delete all your health data including daily logs, blood pressure readings, symptoms, medications, triggers, conditions, providers, and tasks. This cannot be undone."
        confirmLabel={clearing ? "Clearing..." : "Yes, Clear Everything"}
        cancelLabel="Cancel"
        danger
        onConfirm={handleClear}
        onCancel={() => setShowClearConfirm(false)}
      />
    </div>
  );
}
