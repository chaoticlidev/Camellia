/**
 * Tests for the ReportPreview Markdown renderer (XSS safety).
 *
 * The renderMarkdown function escapes HTML entities before processing markdown.
 * This test validates that dangerous payloads are safely escaped and do NOT
 * produce attribute-breakout XSS vectors.
 */

import { describe, it, expect } from "vitest";

// Import renderMarkdown — it was exported from ReportPreview.tsx
import { renderMarkdown } from "../components/export/ReportPreview";

describe("renderMarkdown XSS safety", () => {
  it("escapes double-quotes in table cells", () => {
    const payload = `| x" onmouseover="alert(1) |\n| --- |\n| test |`;
    const html = renderMarkdown(payload);
    // The double-quote should be &quot; — not a literal " that could break attributes
    expect(html).toContain("&quot;");
    // It should NOT contain a literal onmouseover= that isn't escaped
    // (if the quote is escaped, onmouseover becomes part of the cell content)
    expect(html).not.toContain('onmouseover="');
    // Should not contain a literal unescaped double-quote in a dangerous position
    expect(html).not.toContain('" onmouseover=');
  });

  it("escapes HTML tags in inline content", () => {
    const payload = "<script>alert('xss')</script>";
    const html = renderMarkdown(payload);
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });

  it("escapes double-quotes in headings", () => {
    const payload = '# Head"er';
    const html = renderMarkdown(payload);
    expect(html).toContain("&quot;");
    expect(html).not.toContain('Head"er');
  });

  it("escapes ampersands", () => {
    const payload = "Test & Son";
    const html = renderMarkdown(payload);
    expect(html).toContain("&amp;");
    expect(html).not.toContain(" & ");
  });

  it("escapes less-than and greater-than", () => {
    const payload = "a < b > c";
    const html = renderMarkdown(payload);
    expect(html).toContain("&lt;");
    expect(html).toContain("&gt;");
    expect(html).not.toContain("< b >");
  });

  it("escapes single-quotes", () => {
    const payload = "it's a test";
    const html = renderMarkdown(payload);
    expect(html).toContain("&#39;");
  });

  it("complex table XSS payload is fully escaped", () => {
    // Full table with XSS in header and body cells
    const payload = `| Name | x" onfocus="alert(1) autofocus=" |\n| --- | --- |\n| test | <img src=x onerror=alert(1)> |`;
    const html = renderMarkdown(payload);
    // Quotes escaped
    expect(html).toContain("&quot;");
    // Angle brackets escaped
    expect(html).toContain("&lt;");
    expect(html).toContain("&gt;");
    // No literal tags — the content is properly HTML-escaped
    expect(html).not.toContain("<img");
    // "onerror=" appears inside the escaped text content which is safe;
    // verify the full payload is escaped as text
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    // No unescaped attribute breakouts
    expect(html).not.toContain('" onfocus=');
  });

  it("does not contain breaking changes to markdown rendering", () => {
    // Normal markdown should still render correctly after escaping
    const payload = "*Hello* **world**";
    const html = renderMarkdown(payload);
    expect(html).toContain("Hello");
    expect(html).toContain("world");
  });
});
