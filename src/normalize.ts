import { isListedAdvisory } from "./listed.js";
import type {
  Advisory,
  AffectedPackage,
  Dataset,
  RawAdvisory,
  Severity,
  SourceName,
  Watchlist,
} from "./types.js";
import { packageKey } from "./watchlist.js";

const DETAILS_LIMIT = 20_000;
const SEVERITY_RANK: Record<Severity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  unknown: 0,
};

export function normalizeSeverity(value: string | null | undefined): Severity | null {
  if (!value) return null;
  const folded = value.trim().toLowerCase();
  if (folded === "critical") return "critical";
  if (folded === "high") return "high";
  if (folded === "medium" || folded === "moderate") return "medium";
  if (folded === "low") return "low";
  if (folded === "unknown" || folded === "none") return "unknown";
  return null;
}

export function severityFromCvss(score: number | null): Severity | null {
  if (score === null || !Number.isFinite(score) || score <= 0) return null;
  if (score >= 9) return "critical";
  if (score >= 7) return "high";
  if (score >= 4) return "medium";
  return "low";
}

export function usableScore(score: number | null | undefined): number | null {
  if (typeof score !== "number" || !Number.isFinite(score) || score <= 0 || score > 10) return null;
  return score;
}

export function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function buildWhatToDo(affected: AffectedPackage[]): string {
  if (affected.length === 0) {
    return "Read the linked advisory and apply the mitigation it describes.";
  }
  const lines: string[] = [];
  const fixed = affected.filter((row) => row.fixedVersion);
  const open = affected.filter((row) => !row.fixedVersion);
  if (fixed.length > 0) {
    lines.push("Upgrade to a patched release:");
    for (const row of fixed) {
      const range = row.vulnerableRange ? ` Affected versions: ${row.vulnerableRange}.` : "";
      lines.push(`- ${row.packageName} (${row.ecosystem}) to ${row.fixedVersion} or later.${range}`);
    }
  }
  if (open.length > 0) {
    lines.push(fixed.length > 0 ? "No patched version is listed for:" : "No patched version is listed yet.");
    for (const row of open) {
      const range = row.vulnerableRange ? ` Affected versions: ${row.vulnerableRange}.` : "";
      lines.push(`- ${row.packageName} (${row.ecosystem}).${range}`);
    }
    lines.push("Read the advisory and apply the mitigation it describes.");
  }
  return lines.join("\n");
}

export function inWindow(publishedAt: string, now: Date, lookbackDays: number): boolean {
  const published = Date.parse(publishedAt);
  if (Number.isNaN(published)) return false;
  const start = now.getTime() - lookbackDays * 24 * 60 * 60 * 1000;
  return published >= start;
}

export function chooseId(ids: string[]): string {
  const ghsa = ids.find((id) => id.toUpperCase().startsWith("GHSA-"));
  if (ghsa) return `GHSA-${ghsa.slice(5).toLowerCase()}`;
  const cve = ids.find((id) => id.toUpperCase().startsWith("CVE-"));
  if (cve) return cve.toUpperCase();
  return ids[0] ?? "unknown";
}

type RangeEvent = {
  introduced?: string;
  fixed?: string;
  last_affected?: string;
};

export function rangesFromEvents(events: RangeEvent[]): { vulnerableRange: string | null; fixedVersion: string | null }[] {
  const rows: { vulnerableRange: string | null; fixedVersion: string | null }[] = [];
  let introduced: string | null = null;
  for (const event of events) {
    if (event.introduced !== undefined) {
      introduced = event.introduced;
      continue;
    }
    if (event.fixed !== undefined) {
      rows.push({ vulnerableRange: formatRange(introduced, event.fixed, false), fixedVersion: event.fixed });
      introduced = null;
      continue;
    }
    if (event.last_affected !== undefined) {
      rows.push({
        vulnerableRange: formatRange(introduced, event.last_affected, true),
        fixedVersion: null,
      });
      introduced = null;
    }
  }
  if (rows.length === 0 && introduced && introduced !== "0") {
    rows.push({ vulnerableRange: `>= ${introduced}`, fixedVersion: null });
  }
  if (rows.length === 0) rows.push({ vulnerableRange: null, fixedVersion: null });
  return rows;
}

function formatRange(introduced: string | null, end: string, inclusive: boolean): string {
  const finish = inclusive ? `<= ${end}` : `< ${end}`;
  if (!introduced || introduced === "0") return finish;
  return `>= ${introduced}, ${finish}`;
}

export function assembleDataset(
  raws: RawAdvisory[],
  watchlist: Watchlist,
  now: Date,
  lookbackDays: number,
): Dataset {
  const groups = groupRaws(raws);
  const projectsByPackage = indexPackages(watchlist);
  const advisories: Advisory[] = [];

  for (const group of groups) {
    const advisory = mergeGroup(group, watchlist, projectsByPackage);
    if (!advisory) continue;
    if (!isListedAdvisory(advisory)) continue;
    if (!inWindow(advisory.publishedAt, now, lookbackDays)) continue;
    advisories.push(advisory);
  }

  advisories.sort((a, b) => {
    const delta = Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    if (delta !== 0) return delta;
    return a.id.localeCompare(b.id);
  });

  return {
    generatedAt: now.toISOString(),
    lookbackDays,
    windowStart: new Date(now.getTime() - lookbackDays * 24 * 60 * 60 * 1000).toISOString(),
    advisories,
  };
}

function indexPackages(watchlist: Watchlist): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const project of watchlist.projects) {
    for (const pkg of project.packages) {
      const key = packageKey(pkg.ecosystem, pkg.name);
      const current = map.get(key) ?? [];
      current.push(project.id);
      map.set(key, current);
    }
  }
  return map;
}

function groupRaws(raws: RawAdvisory[]): RawAdvisory[][] {
  const parent = raws.map((_, index) => index);
  function find(index: number): number {
    while (parent[index] !== index) {
      parent[index] = parent[parent[index]!]!;
      index = parent[index]!;
    }
    return index;
  }
  function union(a: number, b: number): void {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  }

  const owners = new Map<string, number>();
  raws.forEach((raw, index) => {
    for (const key of identityKeys(raw)) {
      const existing = owners.get(key);
      if (existing === undefined) owners.set(key, index);
      else union(existing, index);
    }
  });

  const groups = new Map<number, RawAdvisory[]>();
  raws.forEach((raw, index) => {
    const root = find(index);
    const list = groups.get(root) ?? [];
    list.push(raw);
    groups.set(root, list);
  });
  return [...groups.values()];
}

function identityKeys(raw: RawAdvisory): string[] {
  const keys = new Set<string>();
  for (const id of raw.ids) {
    const upper = id.toUpperCase();
    if (upper.startsWith("GHSA-")) keys.add(`ghsa:${upper}`);
    else if (upper.startsWith("CVE-")) keys.add(`cve:${upper}`);
    else keys.add(`id:${upper}`);
  }
  return [...keys];
}

function mergeGroup(
  group: RawAdvisory[],
  watchlist: Watchlist,
  projectsByPackage: Map<string, string[]>,
): Advisory | null {
  const ids = unique(group.flatMap((raw) => raw.ids.map((id) => normalizeIdentifier(id))));
  if (ids.length === 0) return null;
  const id = chooseId(ids);
  const publishedAt = choosePublished(group);
  if (!publishedAt) return null;

  const github = group.filter((raw) => raw.source === "github");
  const summarySource = github.find((raw) => oneLine(raw.summary)) ?? group.find((raw) => oneLine(raw.summary));
  const summary = oneLine(summarySource?.summary ?? "") || id;
  const detailsSource = [...group].sort((a, b) => b.details.length - a.details.length)[0];
  let details = (detailsSource?.details ?? "").trim();
  if (oneLine(details) === summary) details = "";
  if (details.length > DETAILS_LIMIT) {
    details = `${details.slice(0, DETAILS_LIMIT).trim()}\n\nThe source advisory continues past this excerpt.`;
  }

  const severity = chooseSeverity(group);
  const cvss = chooseCvss(group);
  const updatedAt = group
    .map((raw) => raw.updatedAt)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1) ?? publishedAt;
  const withdrawnAt = group
    .map((raw) => raw.withdrawnAt)
    .filter((value): value is string => Boolean(value))
    .sort()[0] ?? null;
  const sources = unique(group.map((raw) => raw.source)).sort() as SourceName[];
  const advisoryType = github.find((raw) => raw.advisoryType)?.advisoryType ?? group.find((raw) => raw.advisoryType)?.advisoryType ?? null;
  const references = unique(group.flatMap((raw) => raw.references.map((url) => url.trim()).filter(Boolean))).sort();
  const affected = assignAffected(group, watchlist, projectsByPackage);
  if (affected.length === 0) return null;
  const projectIds = unique(affected.map((row) => row.projectId)).sort();
  const aliases = unique(ids.filter((value) => value !== id)).sort();

  return {
    id,
    ghsaId: ids.find((value) => value.startsWith("GHSA-")) ?? null,
    cveId: ids.find((value) => value.startsWith("CVE-")) ?? null,
    aliases,
    title: summary,
    summary,
    details,
    severity,
    cvssScore: cvss.score,
    cvssVector: cvss.vector,
    publishedAt,
    updatedAt,
    withdrawnAt,
    whatToDo: buildWhatToDo(affected),
    affected,
    references,
    sources,
    advisoryType,
    projectIds,
  };
}

function choosePublished(group: RawAdvisory[]): string | null {
  const githubDates = group
    .filter((raw) => raw.source === "github" && raw.publishedAt)
    .map((raw) => raw.publishedAt as string);
  const pool = githubDates.length > 0 ? githubDates : group.map((raw) => raw.publishedAt).filter((value): value is string => Boolean(value));
  if (pool.length === 0) return null;
  return pool.sort()[0] ?? null;
}

function chooseSeverity(group: RawAdvisory[]): Severity {
  const github = group.find((raw) => raw.source === "github" && raw.severity);
  if (github?.severity) return github.severity;
  const labeled = group.find((raw) => raw.severity);
  if (labeled?.severity) return labeled.severity;
  const fromScore = severityFromCvss(chooseCvss(group).score);
  return fromScore ?? "unknown";
}

function chooseCvss(group: RawAdvisory[]): { score: number | null; vector: string | null } {
  const ranked = [...group].sort((a, b) => Number(b.source === "github") - Number(a.source === "github"));
  for (const raw of ranked) {
    if (raw.cvssScore !== null) return { score: raw.cvssScore, vector: raw.cvssVector };
  }
  const vector = ranked.find((raw) => raw.cvssVector)?.cvssVector ?? null;
  return { score: null, vector };
}

// A repository advisory with a blank ecosystem names the product ("Agentgateway"),
// not a package. The release you upgrade is the GitHub repo.
function repoPackageName(
  pkg: { ecosystem: string; packageName: string },
  projectId: string,
  watchlist: Watchlist,
  matchedPackage: boolean,
): { ecosystem: string; packageName: string } {
  if (matchedPackage || pkg.ecosystem !== "GitHub") return pkg;
  const project = watchlist.projects.find((item) => item.id === projectId);
  if (!project?.repo) return pkg;
  return { ecosystem: "GitHub", packageName: project.repo };
}

function assignAffected(
  group: RawAdvisory[],
  watchlist: Watchlist,
  projectsByPackage: Map<string, string[]>,
): AffectedPackage[] {
  const hints = unique(group.flatMap((raw) => raw.projectHints));
  const rows: TaggedAffected[] = [];

  for (const raw of group) {
    for (const pkg of raw.affected) {
      const matches = projectsByPackage.get(packageKey(pkg.ecosystem, pkg.packageName)) ?? [];
      const targets = matches.length > 0 ? matches : hints;
      for (const projectId of targets) {
        const named = repoPackageName(pkg, projectId, watchlist, matches.length > 0);
        rows.push({
          projectId,
          ecosystem: canonicalDisplayEcosystem(named.ecosystem),
          packageName: named.packageName,
          vulnerableRange: pkg.vulnerableRange,
          fixedVersion: inferFixedVersion(pkg.vulnerableRange, pkg.fixedVersion),
          source: matches.length > 0 ? pkg.source : raw.source,
        });
      }
    }
  }

  if (rows.length === 0) {
    for (const projectId of hints) {
      const project = watchlist.projects.find((item) => item.id === projectId);
      if (!project) continue;
      rows.push({
        projectId,
        ecosystem: "GitHub",
        packageName: project.repo ?? project.name,
        vulnerableRange: null,
        fixedVersion: null,
        source: "github",
      });
    }
  }

  return dedupeAffected(rows);
}

type TaggedAffected = AffectedPackage & { source: SourceName };

function dedupeAffected(rows: TaggedAffected[]): AffectedPackage[] {
  const best = new Map<string, TaggedAffected>();
  for (const row of rows) {
    const key = [
      row.projectId,
      row.ecosystem,
      row.packageName,
      row.fixedVersion ?? "",
      row.vulnerableRange ?? "",
    ].join("|");
    const existing = best.get(key);
    if (!existing || (existing.source !== "github" && row.source === "github")) best.set(key, row);
  }
  return [...best.values()]
    .map(({ source: _source, ...row }) => row)
    .sort((a, b) => {
      const project = a.projectId.localeCompare(b.projectId);
      if (project !== 0) return project;
      const name = a.packageName.localeCompare(b.packageName);
      if (name !== 0) return name;
      return (a.fixedVersion ?? "").localeCompare(b.fixedVersion ?? "");
    });
}

export function inferFixedVersion(vulnerableRange: string | null, fixedVersion: string | null): string | null {
  if (fixedVersion) return fixedVersion;
  if (!vulnerableRange) return null;
  const match = /(?:^|,\s*)<\s*([^\s,]+)\s*$/.exec(vulnerableRange);
  return match?.[1] ?? null;
}

function canonicalDisplayEcosystem(value: string): string {
  const folded = value.trim().toLowerCase();
  const map: Record<string, string> = {
    pypi: "PyPI",
    pip: "PyPI",
    npm: "npm",
    go: "Go",
    nuget: "NuGet",
    rust: "crates.io",
    "crates.io": "crates.io",
    maven: "Maven",
    rubygems: "RubyGems",
    composer: "Packagist",
    packagist: "Packagist",
    git: "GIT",
    github: "GitHub",
  };
  return map[folded] ?? value;
}

function normalizeIdentifier(id: string): string {
  const trimmed = id.trim();
  const upper = trimmed.toUpperCase();
  if (upper.startsWith("GHSA-")) return `GHSA-${trimmed.slice(5).toLowerCase()}`;
  if (upper.startsWith("CVE-")) return upper;
  return trimmed;
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter((value) => value.trim() !== ""))];
}

export function higherSeverity(a: Severity, b: Severity): Severity {
  return SEVERITY_RANK[a] >= SEVERITY_RANK[b] ? a : b;
}
