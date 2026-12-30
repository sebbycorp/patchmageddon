import { existsSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { escapeHtml } from "./format.js";
import { advisoryProjectName, labelSeverity, listedFixedVersion, shortSummary } from "./share.js";
import type { Advisory, Watchlist } from "./types.js";

const FONT_CANDIDATES = [
  "assets/og-fonts/plus-jakarta-sans.ttf",
  "assets/og-fonts/jetbrains-mono.ttf",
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
        defaultFontFamily: fontFiles.some((path) => path.includes("plus-jakarta"))
          ? "Plus Jakarta Sans"
          : fontFiles.some((path) => path.includes("Liberation"))
            ? "Liberation Sans"
            : "DejaVu Sans",
        loadSystemFonts: true,
      },
    });
    return Buffer.from(resvg.render().asPng());
  } catch (error) {
    console.error(`og image failed for ${advisory.id}: ${error instanceof Error ? error.message : error}`);
    return null;
  }
}

export function renderHomeOgPng(summary?: { line: string; needsAction: number; unfixed: number; clear: number }): Buffer | null {
  try {
    const fontFiles = FONT_CANDIDATES.filter((path) => existsSync(path));
    const resvg = new Resvg(homeOgSvg(summary), {
      fitTo: { mode: "width", value: 1200 },
      font: {
        fontFiles,
        defaultFontFamily: fontFiles.some((path) => path.includes("plus-jakarta"))
          ? "Plus Jakarta Sans"
          : "Liberation Sans",
        loadSystemFonts: true,
      },
    });
    return Buffer.from(resvg.render().asPng());
  } catch (error) {
    console.error(`home og image failed: ${error instanceof Error ? error.message : error}`);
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
    .map((line, index) => `<text x="80" y="${318 + index * 52}" fill="#e7f3ff" font-size="40" font-family="Plus Jakarta Sans, Liberation Sans, sans-serif">${line}</text>`)
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#050914"/>
  <g fill="none" stroke="#5ee7ff" stroke-width="1.6">
    <circle cx="98" cy="90" r="8"/>
    <ellipse cx="98" cy="90" rx="22" ry="9" transform="rotate(-28 98 90)"/>
    <ellipse cx="98" cy="90" rx="22" ry="9" transform="rotate(38 98 90)"/>
  </g>
  <circle cx="116" cy="78" r="3.2" fill="#f5c16c"/>
  <text x="136" y="98" fill="#e7f3ff" font-size="28" font-family="Plus Jakarta Sans, Liberation Sans, sans-serif" font-weight="600">patchmageddon</text>
  <rect x="80" y="150" width="${Math.max(120, severity.length * 18 + 36)}" height="40" rx="20" fill="${severityColor.bg}"/>
  <text x="98" y="178" fill="${severityColor.fg}" font-size="22" font-family="Plus Jakarta Sans, Liberation Sans, sans-serif" font-weight="600">${severity}</text>
  <text x="80" y="250" fill="#9ad8ff" font-size="32" font-family="Plus Jakarta Sans, Liberation Sans, sans-serif">${project}</text>
  ${summaryText}
  <text x="80" y="520" fill="#8aa3bb" font-size="26" font-family="JetBrains Mono, Liberation Sans, sans-serif">${id}</text>
  <text x="80" y="564" fill="#e7f3ff" font-size="26" font-family="Plus Jakarta Sans, Liberation Sans, sans-serif">${escapeXml(fixedLine)}</text>
</svg>`;
}

export function homeOgSvg(summary?: { line: string; needsAction: number; unfixed: number; clear: number }): string {
  const line = summary?.line ?? "Patch status for the AI agent stack.";
  const needs = summary ? String(summary.needsAction) : "";
  const unfixed = summary ? String(summary.unfixed) : "";
  const clear = summary ? String(summary.clear) : "";
  const stats = summary
    ? `<text x="80" y="430" fill="#f5c16c" font-size="28" font-family="Plus Jakarta Sans, Liberation Sans, sans-serif">${escapeXml(needs)} need action</text>
  <text x="360" y="430" fill="#ffb4ab" font-size="28" font-family="Plus Jakarta Sans, Liberation Sans, sans-serif">${escapeXml(unfixed)} unfixed</text>
  <text x="600" y="430" fill="#34d399" font-size="28" font-family="Plus Jakarta Sans, Liberation Sans, sans-serif">${escapeXml(clear)} clear</text>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#050914"/>
  <g fill="none" stroke="#5ee7ff" stroke-width="1.8">
    <circle cx="118" cy="118" r="10"/>
    <ellipse cx="118" cy="118" rx="34" ry="14" transform="rotate(-28 118 118)"/>
    <ellipse cx="118" cy="118" rx="34" ry="14" transform="rotate(38 118 118)"/>
  </g>
  <circle cx="146" cy="98" r="4.5" fill="#f5c16c"/>
  <text x="168" y="128" fill="#e7f3ff" font-size="32" font-family="Plus Jakarta Sans, Liberation Sans, sans-serif" font-weight="600">patchmageddon</text>
  <text x="80" y="280" fill="#e7f3ff" font-size="64" font-family="Plus Jakarta Sans, Liberation Sans, sans-serif" font-weight="700">Patch status</text>
  <text x="80" y="340" fill="#9ad8ff" font-size="28" font-family="Plus Jakarta Sans, Liberation Sans, sans-serif">What to run in the AI agent stack.</text>
  <text x="80" y="390" fill="#e7f3ff" font-size="24" font-family="Plus Jakarta Sans, Liberation Sans, sans-serif">${escapeXml(line)}</text>
  ${stats}
  <text x="80" y="540" fill="#8aa3bb" font-size="22" font-family="Plus Jakarta Sans, Liberation Sans, sans-serif">MCP, agent frameworks, gateways, model servers, Kubernetes, Envoy</text>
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
  if (severity === "critical") return { fg: "#ffb4ab", bg: "#3d1718" };
  if (severity === "high") return { fg: "#f5c16c", bg: "#3a2a12" };
  if (severity === "medium") return { fg: "#f8e29a", bg: "#332c12" };
  if (severity === "low") return { fg: "#9af0c4", bg: "#123028" };
  return { fg: "#c9d7e6", bg: "#1b2838" };
}

function escapeXml(value: string): string {
  return escapeHtml(value);
}
