/**
 * First-launch medical disclaimer gate (Phase 12, Step 12.1).
 *
 * Shown once, before the app is usable, until the user acknowledges.
 * Acknowledgment persists in DB-backed settings (survives restarts and
 * webview storage resets). There is deliberately no Escape/backdrop
 * dismissal: the gate is the consent moment. The same disclaimer text
 * appears in every generated report (export_engine DISCLAIMER).
 */
import { useEffect, useRef } from "react";
import { Button } from "../common/Button";
import { Icon } from "../common/Icon";

interface MedicalDisclaimerProps {
  onAcknowledge: () => void;
}

export function MedicalDisclaimer({ onAcknowledge }: MedicalDisclaimerProps) {
  const okButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    okButtonRef.current?.focus();
  }, []);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 4000,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "rgba(0, 0, 0, 0.75)",
        padding: "16px",
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="medical-disclaimer-title"
        aria-describedby="medical-disclaimer-body"
        className="card"
        style={{
          padding: "24px",
          maxWidth: "480px",
          width: "100%",
          marginBottom: 0,
          boxShadow: "0 8px 32px rgba(0, 0, 0, 0.5)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
          <Icon name="warning" size={22} color="var(--brand-pink)" />
          <h2
            id="medical-disclaimer-title"
            style={{ fontSize: "18px", fontWeight: 500, color: "var(--text-primary)", margin: 0 }}
          >
            Before you begin
          </h2>
        </div>
        <div
          id="medical-disclaimer-body"
          style={{ fontSize: "13px", color: "var(--text-tertiary)", lineHeight: 1.6 }}
        >
          <p style={{ marginBottom: "10px" }}>
            Camellia is a personal tracking tool. <strong style={{ fontWeight: 500, color: "var(--text-primary)" }}>This app does not replace professional medical advice</strong>, diagnosis, or treatment. Always consult your healthcare provider for medical decisions.
          </p>
          <p style={{ marginBottom: "10px" }}>
            Entries you record — including blood pressure stages and insights — are calculated aids for your own records, not medical judgments. If something in your data worries you, talk to your provider.
          </p>
          <p>
            Your data stays on this device. There is no account, no telemetry,
            and nothing is sent to a Camellia server.
          </p>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "20px" }}>
          <Button ref={okButtonRef} onClick={onAcknowledge}>
            I understand
          </Button>
        </div>
      </div>
    </div>
  );
}
