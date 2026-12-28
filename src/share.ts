import { displayTitle } from "./titles.js";
import type { Advisory, Watchlist } from "./types.js";

export function labelSeverity(severity: string): string {
  if (severity === "unknown") return "Unknown";
  return severity.slice(0, 1).toUpperCase() + severity.slice(1);
}

export function shortSummary(value: string, limit = 72): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const trimmed = cut.replace(/\s+\S*$/, "").trim();
  return `${trimmed || cut.trim()}…`;
}

export function advisoryProjectName(advisory: Advisory, watchlist: Watchlist): string {
  const project = watchlist.projects.find((item) => item.id === advisory.projectIds[0]);
  return project?.name ?? advisory.projectIds[0] ?? "Advisory";
}

export function advisoryShareTitle(advisory: Advisory, watchlist: Watchlist): string {
  return `${advisoryProjectName(advisory, watchlist)} · ${labelSeverity(advisory.severity)} · ${shortSummary(displayTitle(advisory.title).replace(/`/g, ""))} · patchmageddon`;
}

export function listedFixedVersion(advisory: Advisory): string | null {
  const versions = [...new Set(advisory.affected.map((row) => row.fixedVersion).filter((value): value is string => Boolean(value)))];
  if (versions.length === 0) return null;
  if (versions.length === 1) return versions[0] ?? null;
  return `${versions[0]} +${versions.length - 1}`;
}

export function advisoryOgPath(advisory: Advisory, generated: boolean): string {
  return generated ? `/og/${advisory.id}.png` : "/og.png";
}
