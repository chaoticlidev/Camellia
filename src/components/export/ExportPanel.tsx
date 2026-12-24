import { useState } from "react";
import type { Page } from "../../App";
import {
  getDailyLogs,
  getBloodPressures,
  getMedications,
  getChronicSymptoms,
  getTriggers,
  getConditions,
  getProviders,
  getAppointments,
} from "../../db/storage";
import {
  generateProviderReport,
  generateBPSummary,
  generateMedicationList,
  generateSymptomSummary,
  generateVisitPrep,
  downloadMarkdown,
} from "../../export/export_engine";
import { Card } from "../common/Card";
import { Button } from "../common/Button";
import { Field, Input, Select } from "../common/FormElements";
import { ConfirmModal } from "../common/ConfirmModal";
import { ReportPreview } from "./ReportPreview";

const REPORT_TYPES = [
  "Provider Report",
  "BP Summary",
  "Medication List",
  "Symptom Summary",
  "Visit Prep",
] as const;

interface ExportPanelProps {
  onNavigate?: (page: Page) => void;
}

export function ExportPanel({ onNavigate }: ExportPanelProps) {
  const [reportType, setReportType] = useState<string>("Provider Report");
  const [startDate, setStartDate] = useState(
    new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().split("T")[0]);
  const [previewContent, setPreviewContent] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [showDownloadConfirm, setShowDownloadConfirm] = useState(false);
  const [downloadFilename, setDownloadFilename] = useState("");

  const generateReport = async () => {
    setGenerating(true);
    setPreviewContent(null);
    try {
      const [dailyLogs, bloodPressures, medications, symptoms, triggers, conditions, providers, appointments] =
        await Promise.all([
          getDailyLogs(startDate, endDate),
          getBloodPressures(startDate, endDate),
          getMedications(),
          getChronicSymptoms(),
          getTriggers(),
          getConditions(),
          getProviders(),
          getAppointments(),
        ]);

      let content = "";
      const dateSuffix = `${startDate}_to_${endDate}`;

      switch (reportType) {
        case "Provider Report":
          content = generateProviderReport({
            dailyLogs,
            bloodPressures,
            medications,
            symptoms,
            conditions,
            providers,
            startDate,
            endDate,
          });
          setDownloadFilename(`camellia-provider-report-${dateSuffix}.md`);
          break;
        case "BP Summary":
          content = generateBPSummary(bloodPressures);
          setDownloadFilename(`camellia-bp-summary-${dateSuffix}.md`);
          break;
        case "Medication List":
          content = generateMedicationList(medications);
          setDownloadFilename(`camellia-medication-list-${dateSuffix}.md`);
          break;
        case "Symptom Summary":
          content = generateSymptomSummary(symptoms);
          setDownloadFilename(`camellia-symptom-summary-${dateSuffix}.md`);
          break;
        case "Visit Prep": {
          const upcomingAppt = appointments.find(
            (a) => a.status === "Upcoming" && new Date(a.date) >= new Date(),
          );
          content = generateVisitPrep({
            dailyLogs,
            bloodPressures,
            triggers,
            medications,
            conditions,
            symptoms,
            providers,
            appointment: upcomingAppt,
          });
          setDownloadFilename(`camellia-visit-prep-${dateSuffix}.md`);
          break;
        }
      }

      setPreviewContent(content);
    } catch (err) {
      setPreviewContent(
        `Error generating report: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = () => {
    if (previewContent) {
      downloadMarkdown(previewContent, downloadFilename);
      setShowDownloadConfirm(true);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div style={{ padding: "20px 16px" }}>
      <h2 style={{ fontSize: "20px", fontWeight: 500, color: "var(--c-primary-pink)", marginBottom: "16px" }}>
        Export / Report Builder
      </h2>

      <Card title="Report Settings">
        <Field label="Report type">
          <Select
            options={REPORT_TYPES}
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
          />
        </Field>

        <div style={{ display: "flex", gap: "8px" }}>
          <Field label="Start date">
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </Field>
          <Field label="End date">
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </Field>
        </div>

        <Button onClick={generateReport} disabled={generating}>
          {generating ? "Generating..." : "Generate Report"}
        </Button>
      </Card>

      {previewContent && (
        <>
          <Card title="Preview">
            <ReportPreview content={previewContent} />
          </Card>

          <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
            <Button onClick={handleDownload}>Download .md</Button>
            <Button variant="ghost" onClick={handlePrint}>Print / Save PDF</Button>
          </div>
        </>
      )}

      <Card title="How to Save as PDF">
        <p style={{ fontSize: "13px", color: "var(--c-text-secondary)", lineHeight: 1.5 }}>
          Click "Print / Save PDF" above, then in your browser's print dialog,
          choose "Save as PDF" as the destination. Only the report itself
          prints — the app chrome and mobile layout are excluded. The
          Markdown file is also available for direct download.
        </p>
      </Card>

      <ConfirmModal
        open={showDownloadConfirm}
        title="Report Downloaded"
        message={
          <div>
            <p>Your report has been downloaded as:</p>
            <p style={{ fontFamily: "monospace", fontSize: "12px", marginTop: "4px", color: "var(--c-text)" }}>
              {downloadFilename}
            </p>
            <p style={{ marginTop: "8px" }}>
              Check your browser's Downloads folder.
            </p>
          </div>
        }
        confirmLabel="OK"
        onConfirm={() => setShowDownloadConfirm(false)}
        onCancel={() => setShowDownloadConfirm(false)}
      />
    </div>
  );
}
