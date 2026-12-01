import { chromium } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const markdownPath = resolve("audit/BIZGENIX_CRM_COMPLETE_AUDIT.md");
const htmlPath = resolve("audit/BIZGENIX_CRM_COMPLETE_AUDIT.html");
const pdfPath = resolve("audit/BIZGENIX_CRM_COMPLETE_AUDIT.pdf");
const markdown = await readFile(markdownPath, "utf8");

const escapeHtml = (value) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = (value) => {
  let text = escapeHtml(value);
  text = text.replace(/`([^`]+)`/g, "<code>$1</code>");
  text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  return text;
};

function renderMarkdown(source) {
  const lines = source.split(/\r?\n/);
  const output = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index++;
      continue;
    }
    if (/^```/.test(line)) {
      const code = [];
      index++;
      while (index < lines.length && !/^```/.test(lines[index]))
        code.push(lines[index++]);
      index++;
      output.push(`<pre>${escapeHtml(code.join("\n"))}</pre>`);
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      output.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      index++;
      continue;
    }
    if (
      line.startsWith("|") &&
      lines[index + 1]?.startsWith("|") &&
      /^\|[\s:|-]+\|$/.test(lines[index + 1])
    ) {
      const rows = [];
      while (index < lines.length && lines[index].startsWith("|")) {
        rows.push(
          lines[index]
            .slice(1, -1)
            .split("|")
            .map((cell) => cell.trim()),
        );
        index++;
      }
      const header = rows[0];
      const body = rows.slice(2);
      output.push(
        `<div class="table-wrap"><table class="${header.length === 8 ? "issue-table" : ""}"><thead><tr>${header.map((cell) => `<th>${inline(cell)}</th>`).join("")}</tr></thead><tbody>${body
          .map(
            (row) =>
              `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join("")}</tr>`,
          )
          .join("")}</tbody></table></div>`,
      );
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (index < lines.length && /^\s*[-*]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*[-*]\s+/, ""));
        index++;
      }
      output.push(
        `<ul>${items.map((item) => `<li>${inline(item)}</li>`).join("")}</ul>`,
      );
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*\d+\.\s+/, ""));
        index++;
      }
      output.push(
        `<ol>${items.map((item) => `<li>${inline(item)}</li>`).join("")}</ol>`,
      );
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quote = [];
      while (index < lines.length && /^>\s?/.test(lines[index])) {
        quote.push(lines[index].replace(/^>\s?/, ""));
        index++;
      }
      output.push(`<blockquote>${inline(quote.join(" "))}</blockquote>`);
      continue;
    }
    const paragraph = [line.trim()];
    index++;
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^(#{1,6})\s+/.test(lines[index]) &&
      !/^\s*[-*]\s+/.test(lines[index]) &&
      !/^\s*\d+\.\s+/.test(lines[index]) &&
      !/^>\s?/.test(lines[index]) &&
      !lines[index].startsWith("|") &&
      !/^```/.test(lines[index])
    ) {
      paragraph.push(lines[index].trim());
      index++;
    }
    output.push(`<p>${inline(paragraph.join(" "))}</p>`);
  }
  return output.join("\n");
}

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Bizgenix CRM Complete Audit</title>
<style>
@page { size: A4; margin: 17mm 13mm 18mm; }
* { box-sizing: border-box; }
body { margin: 0; color: #18392b; background: #fff; font: 9.2pt/1.42 Arial, Helvetica, sans-serif; }
main { max-width: 190mm; margin: 0 auto; }
h1 { font-size: 28pt; line-height: 1.05; color: #155c38; margin: 0 0 14mm; padding: 18mm 0 8mm; border-bottom: 3px solid #8dc56b; }
h2 { font-size: 17pt; line-height: 1.15; color: #155c38; margin: 9mm 0 3mm; padding-top: 2mm; break-after: avoid; }
h3 { font-size: 12.5pt; color: #2a6f47; margin: 6mm 0 2mm; break-after: avoid; }
h4 { font-size: 10.5pt; margin: 4mm 0 1.5mm; break-after: avoid; }
p { margin: 0 0 3mm; }
ul, ol { margin: 1mm 0 4mm 6mm; padding-left: 5mm; }
li { margin: 0 0 1.2mm; }
strong { color: #123c28; }
code { font: 8.5pt Consolas, monospace; background: #edf6e8; padding: 0.3mm 0.8mm; border-radius: 2px; }
pre { white-space: pre-wrap; background: #f1f6ee; padding: 3mm; border-left: 3px solid #66a556; font: 8pt/1.4 Consolas, monospace; }
blockquote { margin: 2mm 0 4mm; padding: 3mm 4mm; background: #edf6e8; border-left: 4px solid #62a151; color: #244b37; }
.table-wrap { margin: 2mm 0 5mm; break-inside: auto; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 6.8pt; line-height: 1.25; }
table code { font-size: 0.95em; padding: 0; }
.issue-table th:nth-child(1) { width: 7%; }
.issue-table th:nth-child(2) { width: 8%; }
.issue-table th:nth-child(3) { width: 16%; }
.issue-table th:nth-child(4) { width: 7%; }
.issue-table th:nth-child(5) { width: 19%; }
.issue-table th:nth-child(6) { width: 12%; }
.issue-table th:nth-child(7) { width: 15%; }
.issue-table th:nth-child(8) { width: 16%; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th { background: #1e6b42; color: white; font-weight: 700; }
th, td { text-align: left; vertical-align: top; border: 0.3mm solid #bfd3b6; padding: 1.4mm; overflow-wrap: anywhere; }
tbody tr:nth-child(even) { background: #f4f8f1; }
a { color: #155c38; text-decoration: none; }
@media print { h2 { break-before: auto; } }
</style></head><body><main>${renderMarkdown(markdown)}</main></body></html>`;

await writeFile(htmlPath, html, "utf8");
await mkdir(resolve("audit/evidence"), { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const page = await browser.newPage({ viewport: { width: 1240, height: 1754 } });
await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
await page.pdf({
  path: pdfPath,
  format: "A4",
  printBackground: true,
  preferCSSPageSize: true,
  displayHeaderFooter: true,
  headerTemplate:
    '<div style="font-size:7px;color:#52705f;width:100%;padding:0 13mm;text-align:right">Bizgenix CRM Complete Audit</div>',
  footerTemplate:
    '<div style="font-size:7px;color:#52705f;width:100%;padding:0 13mm;display:flex;justify-content:space-between"><span>25 November 2026</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
  margin: { top: "17mm", right: "13mm", bottom: "18mm", left: "13mm" },
});
await page.evaluate(() => scrollTo(0, 0));
await page.screenshot({
  path: resolve("audit/evidence/2026-11-25-report-preview.png"),
  fullPage: false,
});
await browser.close();
console.log(pdfPath);
