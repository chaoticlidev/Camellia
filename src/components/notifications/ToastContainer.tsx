import { useState, useEffect, useCallback, useRef } from "react";
import { getEnabledReminders } from "../../db/storage";
import { getDueReminders } from "../../engine/reminders";
import type { ToastData } from "./Toast";
import { notifyDesktop } from "../../services/desktopNotifications";
import {
  isReminderDingEnabled,
  playReminderDing,
} from "../../services/reminderSound";

/**
 * In-app toast notification system for Camellia.
 *
 * Checks for due reminders every 60 seconds and displays accessible
 * toast notifications. Toasts auto-dismiss after 8 seconds or can be
 * manually closed. Uses ARIA live region for screen reader support.
 *
 * Tracks which reminders have already been notified this session to
 * prevent duplicate toasts while a reminder is inside its fire window.
 */
export function ToastContainer() {
  const [toasts, setToasts] = useState<ToastData[]>([]);

  /** Set of reminder IDs already notified this session (resets on refresh). */
  const notifiedRef = useRef<Set<string>>(new Set());

  const addToast = useCallback((toast: ToastData) => {
    setToasts((prev) => {
      // Prevent duplicate toasts by ID
      if (prev.some((t) => t.id === toast.id)) return prev;
      return [...prev, toast];
    });

    const dismissMs = toast.autoDismissMs ?? 8000;
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== toast.id));
    }, dismissMs);
    // Best-effort OS notification mirror (opt-in in Settings).
    void notifyDesktop(toast.title, toast.message);
    // Audible cue for actual reminders (toggleable in Settings).
    if (toast.type === "reminder" && isReminderDingEnabled()) {
      playReminderDing();
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Listen for custom toast events
  useEffect(() => {
    const handler = (e: CustomEvent<ToastData>) => {
      addToast(e.detail);
    };
    window.addEventListener("camellia-toast" as any, handler as any);
    return () => window.removeEventListener("camellia-toast" as any, handler as any);
  }, [addToast]);

  // Check for due reminders every 60 seconds
  useEffect(() => {
    const checkReminders = async () => {
      try {
        const reminders = await getEnabledReminders();
        const now = new Date();
        const dueReminders = getDueReminders(reminders, now);

        for (const reminder of dueReminders) {
          // Skip if already notified this session
          if (notifiedRef.current.has(reminder.id)) continue;
          // Mark as notified before dispatching
          notifiedRef.current.add(reminder.id);

          const toastEvent = new CustomEvent("camellia-toast", {
            detail: {
              id: `reminder-${reminder.id}`,
              title: reminder.title,
              message: reminder.message || `${reminder.reminder_type} reminder`,
              type: "reminder" as const,
              autoDismissMs: 15000,
            },
          });
          window.dispatchEvent(toastEvent);
        }
      } catch {
        // Silently fail — reminders are optional
      }
    };

    checkReminders();
    // Align polls to the top of each minute so reminders fire within a
    // second of their set time (a naive 60s interval phase-shifts by up
    // to 59s). The engine's one-sided grace window prevents early firing.
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;
    const scheduleNext = () => {
      if (cancelled) return;
      const msToNextMinute = 60000 - (Date.now() % 60000) + 25;
      timeoutId = setTimeout(async () => {
        if (cancelled) return;
        await checkReminders();
        scheduleNext();
      }, msToNextMinute);
    };
    scheduleNext();
    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Notifications"
      style={{
        position: "fixed",
        top: "16px",
        right: "16px",
        left: "16px",
        maxWidth: "448px",
        margin: "0 auto",
        zIndex: 2000,
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        pointerEvents: "none",
      }}
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          style={{
            pointerEvents: "auto",
            backgroundColor: "var(--c-bg-card)",
            border: `1px solid ${
              toast.type === "reminder"
                ? "var(--c-accent-pink)"
                : toast.type === "warning"
                  ? "var(--c-warm-accent)"
                  : toast.type === "success"
                    ? "var(--c-green)"
                    : "var(--c-border)"
            }`,
            borderRadius: "var(--radius-lg)",
            padding: "12px 16px",
            boxShadow: "0 4px 16px rgba(0, 0, 0, 0.4)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
          }}
        >
          <div style={{ flex: 1 }}>
            <div
              style={{
                fontSize: "13px",
                fontWeight: 500,
                color:
                  toast.type === "reminder"
                    ? "var(--c-accent-pink)"
                    : "var(--c-text)",
                marginBottom: "2px",
              }}
            >
              {toast.title}
              {toast.type !== "reminder" && (
                <span
                  style={{
                    marginLeft: "8px",
                    fontSize: "10px",
                    color: "var(--text-muted)",
                    textTransform: "uppercase",
                    letterSpacing: "1px",
                  }}
                >
                  {toast.type}
                </span>
              )}
            </div>
            <div
              style={{
                fontSize: "12px",
                color: "var(--c-text-secondary)",
                lineHeight: 1.4,
              }}
            >
              {toast.message}
            </div>
          </div>
          <button
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            style={{
              background: "none",
              border: "none",
              color: "var(--c-text-muted)",
              cursor: "pointer",
              fontSize: "16px",
              padding: "0 0 0 8px",
              lineHeight: 1,
            }}
          >
            x
          </button>
        </div>
      ))}
    </div>
  );
}

/** Helper to dispatch a toast from anywhere in the app. */
export function showToast(toast: ToastData) {
  window.dispatchEvent(new CustomEvent("camellia-toast", { detail: toast }));
}
