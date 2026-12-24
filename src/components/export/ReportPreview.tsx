/**
 * Simple Markdown renderer for report previews.
 * Renders headings, bold, italic, lists, and tables as styled HTML.
 * No external dependencies.
 */

interface ReportPreviewProps {
  content: string;
}

/**
 * Render Markdown text to safe HTML.
 * Escapes HTML entities to prevent XSS, then applies simple markdown formatting.
 */
export function renderMarkdown(md: string): string {
  let html = md;

  // Escape HTML — must cover attribute contexts (double-quote and single-quote)
  html = html
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

  // Headings: demoted one level (h2/h3/h4) because previews render inside
  // the Export page, whose own title is the document's h2 under the app h1.
  html = html.replace(/^### (.+)$/gm, '<h4 style="font-size:15px;font-weight: 500;color:var(--c-accent-pink);margin:16px 0 8px 0;">$1</h4>');
  html = html.replace(/^## (.+)$/gm, '<h3 style="font-size:16px;font-weight: 500;color:var(--c-primary-pink);margin:20px 0 8px 0;border:1px solid var(--c-border);padding:6px 8px;">$1</h3>');
  html = html.replace(/^# (.+)$/gm, '<h2 style="font-size:18px;font-weight: 500;color:var(--c-primary-pink);margin:0 0 16px 0;">$1</h2>');

  // Bold
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong style="font-weight: 500;color:var(--c-text);">$1</strong>');

  // Horizontal rules
  html = html.replace(/^---$/gm, '<div style="height:0;border:1px solid var(--c-border);margin:16px 0;"></div>');

  // Tables
  html = html.replace(
    /(\|.+\|)\n(\|[-| :]+\|)\n((?:\|.+\|\n?)+)/g,
    (_, header, _sep, body) => {
      const headerCells = header.split("|").filter((c: string) => c.trim());
      const bodyRows = body.trim().split("\n").map((row: string) =>
        row.split("|").filter((c: string) => c.trim())
      );
      let table = '<table style="width:100%;border-collapse:collapse;margin:8px 0;font-size:12px;">';
      table += "<thead><tr>";
      headerCells.forEach((cell: string) => {
        table += `<th style="text-align:left;padding:6px 8px;border:1px solid var(--c-border);color:var(--c-text);font-weight: 500;background:var(--c-bg-input);">${cell.trim()}</th>`;
      });
      table += "</tr></thead><tbody>";
      bodyRows.forEach((row: string[]) => {
        table += "<tr>";
        row.forEach((cell: string) => {
          table += `<td style="padding:6px 8px;border:1px solid var(--c-border);color:var(--c-text-secondary);">${cell.trim()}</td>`;
        });
        table += "</tr>";
      });
      table += "</tbody></table>";
      return table;
    },
  );

  // Unordered lists
  html = html.replace(
    /^- (.+)$/gm,
    '<li style="margin:2px 0;color:var(--c-text-secondary);font-size:13px;">$1</li>',
  );
  // Wrap consecutive <li> in <ul>
  html = html.replace(
    /(<li[^>]*>.*?<\/li>\n?)+/g,
    (match) => `<ul style="margin:4px 0 8px 20px;padding:0;">${match}</ul>`,
  );

  // Line breaks (blank lines become paragraphs)
  html = html.replace(/\n\n/g, '<br/><br/>');
  html = html.replace(/\n/g, "<br/>");

  return html;
}

export function ReportPreview({ content }: ReportPreviewProps) {
  return (
    <div
      className="report-print-area"
      style={{
        backgroundColor: "var(--c-bg-card)",
        border: "1px solid var(--c-border)",
        borderRadius: "var(--radius-lg)",
        padding: "16px",
        maxHeight: "400px",
        overflow: "auto",
        fontSize: "13px",
        color: "var(--c-text-secondary)",
        lineHeight: 1.6,
      }}
      dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
    />
  );
}
