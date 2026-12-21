import { existsSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { escapeHtml } from "./format.js";
import { advisoryProjectName, labelSeverity, listedFixedVersion, shortSummary } from "./share.js";
import type { Advisory, Watchlist } from "./types.js";

const FONT_CANDIDATES = [
  "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
];

export function renderAdvisoryOgPng(advisory: Advisory, watchlist: Watchlist): Buffer | null {
  try {
    const svg = advisoryOgSvg(advisory, watchlist);
    const fontFiles = FONT_CANDIDATES.filter((path) => existsSync(path));
    const resvg = new Resvg(svg, {
      fitTo: { mode: "width", value: 1200 },
      font: {
        fontFiles,
        defaultFontFamily: fontFiles.some((path) => path.includes("Liberation")) ? "Liberation Sans" : "DejaVu Sans",
        loadSystemFonts: true,
      },
    });
    return Buffer.from(resvg.render().asPng());
  } catch (error) {
    console.error(`og image failed for ${advisory.id}: ${error instanceof Error ? error.message : error}`);
    return null;
  }
}

export function advisoryOgSvg(advisory: Advisory, watchlist: Watchlist): string {
  const project = escapeXml(advisoryProjectName(advisory, watchlist));
  const severity = escapeXml(labelSeverity(advisory.severity));
  const id = escapeXml(advisory.cveId ?? advisory.ghsaId ?? advisory.id);
  const summary = wrapLines(shortSummary(advisory.title, 90), 34).map(escapeXml);
  const fixed = listedFixedVersion(advisory);
  const fixedLine = fixed ? `Fixed in ${fixed}` : "No fixed version listed";
  const severityColor = severityFill(advisory.severity);
  const summaryText = summary
    .map((line, index) => `<text x="80" y="${318 + index * 52}" fill="#f4f4f5" font-size="40" font-family="Liberation Sans, DejaVu Sans, sans-serif">${line}</text>`)
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#0c0c0d"/>
  <rect x="80" y="72" width="36" height="36" rx="10" fill="#f4f4f5"/>
  <text x="90" y="98" fill="#0c0c0d" font-size="22" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-weight="700">P</text>
  <text x="130" y="98" fill="#f4f4f5" font-size="28" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-weight="600">patchmageddon</text>
  <rect x="80" y="150" width="${Math.max(120, severity.length * 18 + 36)}" height="40" rx="20" fill="${severityColor.bg}"/>
  <text x="98" y="178" fill="${severityColor.fg}" font-size="22" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-weight="600">${severity}</text>
  <text x="80" y="250" fill="#b0b0b8" font-size="32" font-family="Liberation Sans, DejaVu Sans, sans-serif">${project}</text>
  ${summaryText}
  <text x="80" y="520" fill="#9a9aa3" font-size="26" font-family="Liberation Sans, DejaVu Sans, sans-serif">${id}</text>
  <text x="80" y="564" fill="#f4f4f5" font-size="26" font-family="Liberation Sans, DejaVu Sans, sans-serif">${escapeXml(fixedLine)}</text>
</svg>`;
}

function wrapLines(value: string, width: number): string[] {
  const words = value.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > width && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

function severityFill(severity: string): { fg: string; bg: string } {
  if (severity === "critical") return { fg: "#ffb4ab", bg: "#4a1c1a" };
  if (severity === "high") return { fg: "#ffc7a1", bg: "#452a16" };
  if (severity === "medium") return { fg: "#f8e29a", bg: "#3d3214" };
  if (severity === "low") return { fg: "#9af0c4", bg: "#143326" };
  return { fg: "#e4e4e7", bg: "#2e2e33" };
}

function escapeXml(value: string): string {
  return escapeHtml(value);
}
