import { listedDataset } from "./listed.js";
import type { Advisory, Dataset, Severity, Watchlist, WatchProject } from "./types.js";
import { minimumSafeUpgrades, type UpgradeAdvice } from "./versions.js";

/**
 * Project status on the home board.
 *
 * Rules, applied to listed advisories in the current window for that project:
 * - Clear: no advisories in the window.
 * - No fix yet: at least one critical or high advisory has no patched version.
 * - Patch available: at least one critical or high advisory exists, and every
 *   critical or high advisory lists a patched version.
 * - Watch: the project has advisories, but none are critical or high
 *   (medium, low, or unknown only).
 *
 * An advisory counts as having a patched version when any affected package
 * row lists a fixed version. Unknown severity is treated as Watch unless a
 * critical or high advisory is also present.
 */
export const PROJECT_STATUSES = ["no-fix", "patch", "watch", "clear"] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  "no-fix": "No fix yet",
  patch: "Patch available",
  watch: "Watch",
  clear: "Clear",
};

export const STATUS_RANK: Record<ProjectStatus, number> = {
  "no-fix": 0,
  patch: 1,
  watch: 2,
  clear: 3,
};

export const SEVERITY_RANK: Record<Severity, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  unknown: 1,
};

export type BoardFilterStatus = "all" | "action" | "clear";

export type ProjectTile = {
  project: WatchProject;
  categoryName: string;
  status: ProjectStatus;
  advisories: Advisory[];
  worstSeverity: Severity | null;
  criticalCount: number;
  highCount: number;
  newestAt: string | null;
  important: Advisory[];
  upgrades: UpgradeAdvice[];
  unfixedCount: number;
};

export type BoardSummary = {
  total: number;
  needsAction: number;
  unfixed: number;
  patch: number;
  watch: number;
  clear: number;
  line: string;
};

export function advisoryHasFix(advisory: Advisory): boolean {
  return advisory.affected.some((row) => Boolean(row.fixedVersion));
}

export function advisoryIsUnpatched(advisory: Advisory): boolean {
  return !advisoryHasFix(advisory);
}

export function isSevere(severity: Severity): boolean {
  return severity === "critical" || severity === "high";
}

export function classifyProject(advisories: Advisory[]): ProjectStatus {
  if (advisories.length === 0) return "clear";
  const severe = advisories.filter((advisory) => isSevere(advisory.severity));
  if (severe.some(advisoryIsUnpatched)) return "no-fix";
  if (severe.length > 0) return "patch";
  return "watch";
}

export function needsAction(status: ProjectStatus): boolean {
  return status === "no-fix" || status === "patch";
}

export function worstSeverity(advisories: Advisory[]): Severity | null {
  if (advisories.length === 0) return null;
  return advisories.reduce<Severity>((worst, advisory) => {
    return SEVERITY_RANK[advisory.severity] > SEVERITY_RANK[worst] ? advisory.severity : worst;
  }, "unknown");
}

export function newestAdvisoryAt(advisories: Advisory[]): string | null {
  let newest: string | null = null;
  let newestMs = Number.NEGATIVE_INFINITY;
  for (const advisory of advisories) {
    const ms = Date.parse(advisory.publishedAt);
    if (!Number.isFinite(ms)) continue;
    if (ms > newestMs) {
      newestMs = ms;
      newest = advisory.publishedAt;
    }
  }
  return newest;
}

/** Critical first, then no listed fix, then newest. */
export function importantAdvisories(advisories: Advisory[], limit = 2): Advisory[] {
  return [...advisories]
    .sort((a, b) => {
      const critical = Number(b.severity === "critical") - Number(a.severity === "critical");
      if (critical !== 0) return critical;
      const unpatched = Number(advisoryIsUnpatched(b)) - Number(advisoryIsUnpatched(a));
      if (unpatched !== 0) return unpatched;
      const delta = Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
      if (delta !== 0) return delta;
      return a.id.localeCompare(b.id);
    })
    .slice(0, limit);
}

export function compareTiles(a: ProjectTile, b: ProjectTile): number {
  const status = STATUS_RANK[a.status] - STATUS_RANK[b.status];
  if (status !== 0) return status;
  const severity =
    (b.worstSeverity ? SEVERITY_RANK[b.worstSeverity] : 0) - (a.worstSeverity ? SEVERITY_RANK[a.worstSeverity] : 0);
  if (severity !== 0) return severity;
  const newest = Date.parse(b.newestAt ?? "") - Date.parse(a.newestAt ?? "");
  if (Number.isFinite(newest) && newest !== 0) return newest;
  return a.project.name.localeCompare(b.project.name);
}

export function tileForProject(
  project: WatchProject,
  dataset: Dataset,
  watchlist: Watchlist,
): ProjectTile {
  const advisories = dataset.advisories.filter((advisory) => advisory.projectIds.includes(project.id));
  const category = watchlist.categories.find((item) => item.id === project.category);
  return {
    project,
    categoryName: category?.name ?? project.category,
    status: classifyProject(advisories),
    advisories,
    worstSeverity: worstSeverity(advisories),
    criticalCount: advisories.filter((advisory) => advisory.severity === "critical").length,
    highCount: advisories.filter((advisory) => advisory.severity === "high").length,
    newestAt: newestAdvisoryAt(advisories),
    important: importantAdvisories(advisories),
    upgrades: minimumSafeUpgrades(advisories, project.id),
    unfixedCount: advisories.filter(advisoryIsUnpatched).length,
  };
}

export function buildBoard(dataset: Dataset, watchlist: Watchlist): ProjectTile[] {
  dataset = listedDataset(dataset);
  return watchlist.projects.map((project) => tileForProject(project, dataset, watchlist)).sort(compareTiles);
}

export function summarizeBoard(tiles: ProjectTile[]): BoardSummary {
  const unfixed = tiles.filter((tile) => tile.status === "no-fix").length;
  const patch = tiles.filter((tile) => tile.status === "patch").length;
  const watch = tiles.filter((tile) => tile.status === "watch").length;
  const clear = tiles.filter((tile) => tile.status === "clear").length;
  const needsActionCount = unfixed + patch;
  const parts = [
    `${needsActionCount} ${needsActionCount === 1 ? "project needs" : "projects need"} action`,
    `${unfixed} ${unfixed === 1 ? "has" : "have"} unfixed issues`,
    `${clear} clear`,
  ];
  if (watch > 0) parts.push(`${watch} to watch`);
  return {
    total: tiles.length,
    needsAction: needsActionCount,
    unfixed,
    patch,
    watch,
    clear,
    line: parts.join(", "),
  };
}

export function safeVersionLine(upgrade: UpgradeAdvice): string {
  if (!upgrade.version) return `No patched version is listed yet for ${upgrade.packageName}.`;
  return `${upgrade.packageName} >= ${upgrade.version}`;
}
