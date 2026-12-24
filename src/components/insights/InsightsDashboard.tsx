import { useState, useEffect } from "react";
import {
  getBloodPressures,
  getMedications,
  getDailyLogs,
  getChronicSymptoms,
} from "../../db/storage";
import {
  generateAllInsights,
  generateAllFlags,
  weeklySummary,
} from "../../engine/insights";
import { enrichBP } from "../../engine/formulas";
import type { Insight, Flag, BloodPressure } from "../../db/models";
import { Card } from "../common/Card";

export function InsightsDashboard() {
  const [insights, setInsights] = useState<Insight[]>([]);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [bps, meds, logs, symptoms] = await Promise.all([
        getBloodPressures(),
        getMedications(),
        getDailyLogs(),
        getChronicSymptoms(),
      ]);

      const enrichedBPs = bps.map(enrichBP);

      const genInsights = generateAllInsights({
        bps: enrichedBPs,
        medications: meds,
        dailyLogs: logs,
      });

      const latestBP = enrichedBPs.length > 0 ? enrichedBPs[0] : null;
      const genFlags = generateAllFlags({
        latestBP,
        medications: meds,
        symptoms,
      });

      const weekSum = weeklySummary(logs);

      setInsights(genInsights);
      setFlags(genFlags);
      setSummary(weekSum);
      setLoading(false);
    };
    load();
  }, []);

  if (loading) {
    return (
      <div style={{ padding: "20px 16px", color: "var(--c-text-muted)", textAlign: "center", marginTop: "40px" }}>
        Loading insights...
      </div>
    );
  }

  const activeFlags = flags.filter((f) => !f.dismissed);
  const alertFlags = activeFlags.filter((f) => f.severity === "alert");
  const warningFlags = activeFlags.filter((f) => f.severity === "warning");

  return (
    <div style={{ padding: "20px 16px" }}>
      <h2 style={{ fontSize: "20px", fontWeight: 500, color: "var(--c-primary-pink)", marginBottom: "16px" }}>
        Insights
      </h2>

      {/* Active Flags */}
      {alertFlags.length > 0 && (
        <Card title="Alerts" accent>
          {alertFlags.map((flag) => (
            <div
              key={flag.id}
              style={{
                padding: "10px 12px",
                border: "1px solid var(--c-alert-red)",
                borderRadius: "var(--radius)",
                backgroundColor: "rgba(255, 76, 82, 0.1)",
                marginBottom: "8px",
              }}
            >
              <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--c-alert-red)" }}>
                {flag.title}
              </div>
              <div style={{ fontSize: "12px", color: "var(--c-text-secondary)", marginTop: "4px" }}>
                {flag.body}
              </div>
            </div>
          ))}
        </Card>
      )}

      {warningFlags.length > 0 && (
        <Card title="Warnings">
          {warningFlags.map((flag) => (
            <div
              key={flag.id}
              style={{
                padding: "10px 12px",
                border: "1px solid var(--c-warm-accent)",
                borderRadius: "var(--radius)",
                backgroundColor: "rgba(235, 148, 125, 0.1)",
                marginBottom: "8px",
              }}
            >
              <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--c-warm-accent)" }}>
                {flag.title}
              </div>
              <div style={{ fontSize: "12px", color: "var(--c-text-secondary)", marginTop: "4px" }}>
                {flag.body}
              </div>
            </div>
          ))}
        </Card>
      )}

      {activeFlags.length === 0 && (
        <Card>
          <p style={{ fontSize: "13px", color: "var(--c-green)", textAlign: "center" }}>
            No active alerts or warnings.
          </p>
        </Card>
      )}

      {/* Weekly Summary */}
      <Card title="Weekly Summary">
        <p style={{ fontSize: "13px", color: "var(--c-text-secondary)", lineHeight: 1.5 }}>
          {summary}
        </p>
      </Card>

      {/* Trend Insights */}
      {insights.length > 0 && (
        <Card title="Trends">
          {insights.map((insight) => (
            <div
              key={insight.id}
              style={{
                padding: "10px 12px",
                border: insight.severity === "warning"
                  ? "1px solid var(--c-warm-accent)"
                  : "1px solid var(--c-border)",
                borderRadius: "var(--radius)",
                backgroundColor: insight.severity === "warning"
                  ? "rgba(235, 148, 125, 0.08)"
                  : "var(--c-bg-input)",
                marginBottom: "8px",
              }}
            >
              <div
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: insight.severity === "warning"
                    ? "var(--c-warm-accent)"
                    : "var(--c-accent-pink)",
                }}
              >
                {insight.title}
                {insight.severity === "warning" && (
                  <span className="badge-warning" style={{ marginLeft: "8px" }}>
                    Warning
                  </span>
                )}
              </div>
              <div style={{ fontSize: "12px", color: "var(--c-text-secondary)", marginTop: "4px", lineHeight: 1.5 }}>
                {insight.body}
              </div>
            </div>
          ))}
        </Card>
      )}

      {insights.length === 0 && activeFlags.length === 0 && (
        <Card>
          <p style={{ fontSize: "13px", color: "var(--c-text-muted)", textAlign: "center", lineHeight: 1.6 }}>
            Log more blood pressure readings and add medication start dates to see trend insights. The insights engine compares your data over time and flags meaningful changes.
          </p>
        </Card>
      )}

    </div>
  );
}
