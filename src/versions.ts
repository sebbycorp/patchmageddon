import type { Advisory, AffectedPackage } from "./types.js";

export type VersionStatus = "affected" | "not-affected" | "unknown";

export type AffectedResult = {
  status: VersionStatus;
  message: string;
};

export type UpgradeAdvice = {
  packageName: string;
  ecosystem: string;
  version: string | null;
  fixedCount: number;
  unfixedCount: number;
  total: number;
  phrase: string;
  command: string | null;
};

type PreKind = "dev" | "a" | "b" | "rc";

type ParsedVersion = {
  release: number[];
  pre: { kind: PreKind; n: number } | null;
  post: number | null;
};

type Clause = {
  op: "<" | "<=" | ">" | ">=" | "=";
  version: string;
};

const PRE_RANK: Record<PreKind, number> = { dev: 0, a: 1, b: 2, rc: 3 };

export function normalizeRange(value: string | null | undefined): string | null {
  if (!value) return null;
  let text = value.trim();
  if (!text) return null;
  text = text.replace(/>\s+=/g, ">=");
  text = text.replace(/<\s+=/g, "<=");
  text = text.replace(/=\s+=/g, "==");
  text = text.replace(/(<=|>=|==|<|>)(?=[0-9A-Za-z])/g, "$1 ");
  text = text.replace(/\s*,\s*/g, ", ");
  text = text.replace(/\s+/g, " ").trim();
  return text;
}

export function compareVersions(left: string, right: string): number {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) {
    if (!a && !b) return left.localeCompare(right);
    return a ? 1 : -1;
  }
  const len = Math.max(a.release.length, b.release.length);
  for (let i = 0; i < len; i += 1) {
    const delta = (a.release[i] ?? 0) - (b.release[i] ?? 0);
    if (delta !== 0) return delta < 0 ? -1 : 1;
  }
  const pre = comparePre(a, b);
  if (pre !== 0) return pre;
  return (a.post ?? 0) - (b.post ?? 0) === 0 ? 0 : (a.post ?? 0) < (b.post ?? 0) ? -1 : 1;
}

export function parseVersion(value: string): ParsedVersion | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const stripped = trimmed.replace(/^[vV]/, "");
  const match =
    /^(\d+(?:\.\d+)*)(?:[-_.]?(dev|a|alpha|b|beta|rc|c|pre|preview)[-_.]?(\d+)?)?(?:[-_.]?(post|r|rev)[-_.]?(\d+)?)?/i.exec(
      stripped,
    );
  if (!match) return null;
  const release = (match[1] ?? "")
    .split(".")
    .map((part) => Number(part))
    .filter((part) => Number.isFinite(part));
  if (release.length === 0) return null;
  const preKind = normalizePre(match[2] ?? null);
  const pre = preKind ? { kind: preKind, n: match[3] ? Number(match[3]) : 0 } : null;
  const post = match[4] ? (match[5] ? Number(match[5]) : 0) : null;
  const consumed = match[0]?.length ?? 0;
  const rest = stripped.slice(consumed);
  if (rest && !/^(\+[0-9A-Za-z.-]+)?$/.test(rest) && !/^[-_.]?(post|r|rev)/i.test(rest)) {
    if (!/^[.+_-]/.test(rest) && rest.length > 0 && !/^\d/.test(stripped)) return null;
  }
  return { release, pre, post };
}

export function evaluateAffected(
  version: string,
  rows: Pick<AffectedPackage, "vulnerableRange" | "fixedVersion">[],
): AffectedResult {
  if (!parseVersion(version)) {
    return { status: "unknown", message: "That version could not be parsed. Use a release like 0.36.0 or v1.8.0." };
  }
  if (rows.length === 0) {
    return { status: "unknown", message: "No affected package rows are listed for this check." };
  }

  let sawAffected = false;
  let sawUnknown = false;
  let sawNoFix = false;
  let sawUnparsed = false;
  const notes: string[] = [];

  for (const row of rows) {
    const range = normalizeRange(row.vulnerableRange);
    const fixed = row.fixedVersion?.trim() || null;
    if (!fixed) sawNoFix = true;
    if (fixed && compareVersions(version, fixed) >= 0) continue;
    if (!range) {
      if (fixed) sawAffected = true;
      else {
        sawUnknown = true;
        notes.push("No affected range or fixed version is listed.");
      }
      continue;
    }
    if (isAllVersions(range)) {
      sawAffected = true;
      continue;
    }
    const clauses = parseRange(range);
    if (!clauses) {
      sawUnparsed = true;
      sawUnknown = true;
      continue;
    }
    if (clauses.every((clause) => matchesClause(version, clause))) {
      sawAffected = true;
    }
  }

  if (sawAffected) {
    return {
      status: "affected",
      message: sawNoFix
        ? "This version is affected. No fix is listed for at least one matching advisory."
        : "This version is affected.",
    };
  }
  if (sawUnparsed && !sawAffected) {
    return {
      status: "unknown",
      message: "The affected range could not be parsed, so this version cannot be checked automatically.",
    };
  }
  if (sawUnknown) {
    return {
      status: "unknown",
      message: notes[0] ?? "This advisory does not list a range that can be checked.",
    };
  }
  return { status: "not-affected", message: "This version is not affected." };
}

export function advisoryAffected(version: string, advisory: Advisory): AffectedResult {
  return evaluateAffected(version, advisory.affected);
}

export function minimumSafeUpgrades(advisories: Advisory[], projectId: string): UpgradeAdvice[] {
  const groups = new Map<string, { packageName: string; ecosystem: string; rows: Advisory[] }>();
  for (const advisory of advisories) {
    const matched = advisory.affected.filter((row) => row.projectId === projectId);
    const keys = new Set(
      matched.map((row) => `${row.ecosystem.toLowerCase()}|${row.packageName.toLowerCase()}`),
    );
    for (const key of keys) {
      const row = matched.find(
        (item) => `${item.ecosystem.toLowerCase()}|${item.packageName.toLowerCase()}` === key,
      );
      if (!row) continue;
      const current = groups.get(key) ?? { packageName: row.packageName, ecosystem: row.ecosystem, rows: [] };
      current.rows.push(advisory);
      groups.set(key, current);
    }
  }

  return [...groups.values()]
    .map((group) => adviceForPackage(group.rows, projectId, group.packageName, group.ecosystem))
    .sort((a, b) => a.packageName.localeCompare(b.packageName));
}

export function minimumSafeUpgrade(advisories: Advisory[], projectId: string): UpgradeAdvice | null {
  const upgrades = minimumSafeUpgrades(advisories, projectId);
  if (upgrades.length === 0) return null;
  const preferred =
    upgrades.find((item) => item.packageName.toLowerCase() === projectId.toLowerCase()) ?? upgrades[0];
  return preferred ?? null;
}

export function upgradeCommand(ecosystem: string, packageName: string, version: string | null): string | null {
  if (!version) return null;
  const eco = ecosystem.trim().toLowerCase();
  if (eco === "pypi" || eco === "pip") return `pip install --upgrade '${packageName}>=${stripV(version)}'`;
  if (eco === "npm") return `npm install ${packageName}@${stripV(version)}`;
  if (eco === "go") {
    const tagged = version.startsWith("v") ? version : `v${stripV(version)}`;
    return `go get ${packageName}@${tagged}`;
  }
  if (eco === "crates.io" || eco === "rust") return `cargo update -p ${packageName} --precise ${stripV(version)}`;
  if (eco === "nuget") return `dotnet add package ${packageName} --version ${stripV(version)}`;
  if (eco === "maven") return `mvn versions:use-dep-version -Dincludes=${packageName} -DdepVersion=${stripV(version)}`;
  if (eco === "rubygems") return `gem install ${packageName} -v ${stripV(version)}`;
  if (eco === "packagist" || eco === "composer") return `composer require ${packageName}:${stripV(version)}`;
  return null;
}

function adviceForPackage(
  advisories: Advisory[],
  projectId: string,
  packageName: string,
  ecosystem: string,
): UpgradeAdvice {
  let version: string | null = null;
  let fixedCount = 0;
  let unfixedCount = 0;
  for (const advisory of advisories) {
    const rows = advisory.affected.filter(
      (row) =>
        row.projectId === projectId &&
        row.packageName.toLowerCase() === packageName.toLowerCase() &&
        row.ecosystem.toLowerCase() === ecosystem.toLowerCase(),
    );
    const fixes = rows.map((row) => row.fixedVersion).filter((value): value is string => Boolean(value));
    if (fixes.length === 0) {
      unfixedCount += 1;
      continue;
    }
    fixedCount += 1;
    const highest = fixes.reduce((best, current) => (compareVersions(current, best) > 0 ? current : best));
    if (!version || compareVersions(highest, version) > 0) version = highest;
  }
  const total = advisories.length;
  const phrase = upgradePhrase(packageName, version, fixedCount, unfixedCount, total);
  return {
    packageName,
    ecosystem,
    version,
    fixedCount,
    unfixedCount,
    total,
    phrase,
    command: upgradeCommand(ecosystem, packageName, version),
  };
}

function upgradePhrase(
  packageName: string,
  version: string | null,
  fixedCount: number,
  unfixedCount: number,
  total: number,
): string {
  if (!version) return `No patched version is listed yet for ${packageName}.`;
  if (unfixedCount === 0) return `${packageName} ${version} or later fixes ${fixedCount} of ${total}`;
  const noun = unfixedCount === 1 ? "has" : "have";
  return `${packageName} ${version} or later fixes ${fixedCount} of ${total} listed; ${unfixedCount} ${noun} no fix yet`;
}

function isAllVersions(range: string): boolean {
  return /^all versions\b/i.test(range.trim());
}

function parseRange(range: string): Clause[] | null {
  const parts = range.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return null;
  const clauses: Clause[] = [];
  for (const part of parts) {
    const match = /^(<=|>=|<|>|=|==)?\s*(.+)$/.exec(part);
    if (!match) return null;
    const rawOp = match[1] ?? "=";
    const op = rawOp === "==" ? "=" : (rawOp as Clause["op"]);
    const version = (match[2] ?? "").trim();
    if (!parseVersion(version)) return null;
    clauses.push({ op, version });
  }
  return clauses;
}

function matchesClause(version: string, clause: Clause): boolean {
  const cmp = compareVersions(version, clause.version);
  if (clause.op === "<") return cmp < 0;
  if (clause.op === "<=") return cmp <= 0;
  if (clause.op === ">") return cmp > 0;
  if (clause.op === ">=") return cmp >= 0;
  return cmp === 0;
}

function comparePre(a: ParsedVersion, b: ParsedVersion): number {
  if (!a.pre && !b.pre) return 0;
  if (!a.pre && b.pre) return b.pre.kind === "dev" || b.pre.kind === "a" || b.pre.kind === "b" || b.pre.kind === "rc" ? 1 : 1;
  if (a.pre && !b.pre) return -1;
  if (!a.pre || !b.pre) return 0;
  const rank = PRE_RANK[a.pre.kind] - PRE_RANK[b.pre.kind];
  if (rank !== 0) return rank < 0 ? -1 : 1;
  return a.pre.n === b.pre.n ? 0 : a.pre.n < b.pre.n ? -1 : 1;
}

function normalizePre(value: string | null): PreKind | null {
  if (!value) return null;
  const folded = value.toLowerCase();
  if (folded === "dev") return "dev";
  if (folded === "a" || folded === "alpha") return "a";
  if (folded === "b" || folded === "beta") return "b";
  if (folded === "rc" || folded === "c" || folded === "pre" || folded === "preview") return "rc";
  return null;
}

function stripV(value: string): string {
  return value.replace(/^[vV]/, "");
}
