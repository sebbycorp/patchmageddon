import { postJson, type FetchLike } from "../http.js";
import { normalizeSeverity, oneLine, rangesFromEvents, usableScore } from "../normalize.js";
import type { Ecosystem, RawAdvisory, RawPackage, WatchPackage } from "../types.js";
import { osvEcosystem } from "../watchlist.js";

type OsvEvent = { introduced?: string; fixed?: string; last_affected?: string };

type OsvAffected = {
  package?: { ecosystem?: string; name?: string };
  ranges?: { type?: string; events?: OsvEvent[] }[];
};

type OsvVuln = {
  id?: string;
  summary?: string;
  details?: string;
  aliases?: string[];
  published?: string;
  modified?: string;
  withdrawn?: string;
  references?: { url?: string }[];
  severity?: { type?: string; score?: string }[];
  database_specific?: { severity?: string };
  affected?: OsvAffected[];
};

export function parseOsvVulnerability(input: unknown): RawAdvisory | null {
  if (!isRecord(input)) return null;
  const vuln = input as OsvVuln;
  if (!vuln.id) return null;
  const ids = [vuln.id, ...(vuln.aliases ?? [])];
  const cvss = readCvss(vuln.severity ?? []);
  return {
    ids,
    summary: oneLine(vuln.summary ?? ""),
    details: (vuln.details ?? "").trim(),
    severity: normalizeSeverity(vuln.database_specific?.severity) ?? cvss.severity,
    cvssScore: cvss.score,
    cvssVector: cvss.vector,
    publishedAt: vuln.published ?? null,
    updatedAt: vuln.modified ?? null,
    withdrawnAt: vuln.withdrawn ?? null,
    affected: (vuln.affected ?? []).flatMap(parseAffected),
    references: (vuln.references ?? []).map((reference) => reference.url ?? "").filter(Boolean),
    source: "osv",
    advisoryType: null,
    projectHints: [],
  };
}

export async function fetchOsvAdvisories(options: {
  packages: WatchPackage[];
  fetchImpl?: FetchLike;
}): Promise<RawAdvisory[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const queries = options.packages.map((pkg) => ({
    package: { name: pkg.name, ecosystem: osvEcosystem(pkg.ecosystem as Ecosystem) },
  }));
  const raws: RawAdvisory[] = [];
  for (let offset = 0; offset < queries.length; offset += 20) {
    const chunk = queries.slice(offset, offset + 20);
    const json = await postJson("https://api.osv.dev/v1/querybatch", { queries: chunk }, { headers: { "user-agent": "patchmageddon" } }, fetchImpl);
    if (!isRecord(json) || !Array.isArray(json.results)) {
      throw new Error("OSV querybatch returned an unexpected payload.");
    }
    for (const result of json.results) {
      if (!isRecord(result) || !Array.isArray(result.vulns)) continue;
      for (const vuln of result.vulns) {
        const parsed = parseOsvVulnerability(vuln);
        if (parsed) raws.push(parsed);
      }
    }
  }
  return raws;
}

function parseAffected(affected: OsvAffected): RawPackage[] {
  const name = affected.package?.name?.trim();
  const ecosystem = affected.package?.ecosystem?.trim();
  if (!name || !ecosystem) return [];
  const ranges = (affected.ranges ?? []).filter((range) => range.type === "ECOSYSTEM" || range.type === "SEMVER" || range.type === "GIT");
  const preferred = ranges.some((range) => range.type === "ECOSYSTEM")
    ? ranges.filter((range) => range.type === "ECOSYSTEM")
    : ranges;
  const parsed = preferred.flatMap((range) => rangesFromEvents(range.events ?? []));
  const rows = parsed.length > 0 ? parsed : [{ vulnerableRange: null, fixedVersion: null }];
  return rows.map((row) => ({
    ecosystem,
    packageName: name,
    vulnerableRange: row.vulnerableRange,
    fixedVersion: row.fixedVersion,
    source: "osv" as const,
  }));
}

function readCvss(entries: { type?: string; score?: string }[]): { score: number | null; vector: string | null; severity: ReturnType<typeof normalizeSeverity> } {
  const preferred = entries.find((entry) => entry.type === "CVSS_V3") ?? entries[0];
  const scoreText = preferred?.score?.trim() ?? "";
  if (scoreText.startsWith("CVSS:")) return { score: null, vector: scoreText, severity: null };
  return { score: usableScore(Number(scoreText)), vector: null, severity: null };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
