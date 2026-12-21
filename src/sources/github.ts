import { getJson, type FetchLike } from "../http.js";
import { normalizeSeverity, oneLine, usableScore } from "../normalize.js";
import type { Ecosystem, RawAdvisory, RawPackage, WatchProject } from "../types.js";
import { githubEcosystem } from "../watchlist.js";

const API = "https://api.github.com";

type GithubVulnerability = {
  package?: { ecosystem?: string; name?: string } | null;
  vulnerable_version_range?: string | null;
  first_patched_version?: string | null;
  patched_versions?: string | null;
};

type GithubAdvisoryJson = {
  ghsa_id?: string;
  cve_id?: string | null;
  summary?: string;
  description?: string | null;
  severity?: string | null;
  published_at?: string | null;
  updated_at?: string | null;
  withdrawn_at?: string | null;
  html_url?: string;
  type?: string;
  references?: unknown;
  identifiers?: { type?: string; value?: string }[];
  cvss_severities?: {
    cvss_v3?: { score?: number | null; vector_string?: string | null };
    cvss_v4?: { score?: number | null; vector_string?: string | null };
  };
  vulnerabilities?: GithubVulnerability[];
};

export function parseGithubAdvisory(input: unknown, projectHint: string | null): RawAdvisory | null {
  if (!isRecord(input)) return null;
  const item = input as GithubAdvisoryJson;
  const ids = new Set<string>();
  if (item.ghsa_id) ids.add(item.ghsa_id);
  if (item.cve_id) ids.add(item.cve_id);
  for (const identifier of item.identifiers ?? []) {
    if (identifier.value) ids.add(identifier.value);
  }
  if (ids.size === 0) return null;

  const v3 = item.cvss_severities?.cvss_v3;
  const v4 = item.cvss_severities?.cvss_v4;
  const score = usableScore(v3?.score) ?? usableScore(v4?.score);
  const vector = cleanVector(v3?.vector_string) ?? cleanVector(v4?.vector_string);

  return {
    ids: [...ids],
    summary: oneLine(item.summary ?? ""),
    details: (item.description ?? "").trim(),
    severity: normalizeSeverity(item.severity),
    cvssScore: score,
    cvssVector: vector,
    publishedAt: item.published_at ?? null,
    updatedAt: item.updated_at ?? null,
    withdrawnAt: item.withdrawn_at ?? null,
    affected: (item.vulnerabilities ?? []).flatMap((vuln) => parseVulnerability(vuln)),
    references: referencesFrom(item),
    source: "github",
    advisoryType: item.type ?? null,
    projectHints: projectHint ? [projectHint] : [],
  };
}

export async function fetchGithubAdvisories(options: {
  projects: WatchProject[];
  token?: string;
  windowStartMs: number;
  fetchImpl?: FetchLike;
}): Promise<RawAdvisory[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const headers = githubHeaders(options.token);
  const raws: RawAdvisory[] = [];

  for (const project of options.projects) {
    for (const pkg of project.packages) {
      const ecosystem = githubEcosystem(pkg.ecosystem as Ecosystem);
      if (!ecosystem) continue;
      const page = await fetchPackagePages(ecosystem, pkg.name, headers, options.windowStartMs, fetchImpl);
      raws.push(...page);
    }
    if (project.repo) {
      raws.push(...(await fetchRepoPages(project.repo, project.id, headers, fetchImpl)));
    }
  }
  return raws;
}

async function fetchPackagePages(
  ecosystem: string,
  name: string,
  headers: Headers,
  windowStartMs: number,
  fetchImpl: FetchLike,
): Promise<RawAdvisory[]> {
  const raws: RawAdvisory[] = [];
  for (let page = 1; page <= 10; page++) {
    const params = new URLSearchParams({
      ecosystem,
      affects: name,
      per_page: "100",
      sort: "published",
      direction: "desc",
      page: String(page),
    });
    const { json } = await getJson(`${API}/advisories?${params}`, { headers }, fetchImpl);
    if (!Array.isArray(json) || json.length === 0) break;
    const times: number[] = [];
    for (const item of json) {
      const parsed = parseGithubAdvisory(item, null);
      if (parsed) raws.push(parsed);
      if (isRecord(item) && typeof item.published_at === "string") {
        const time = Date.parse(item.published_at);
        if (!Number.isNaN(time)) times.push(time);
      }
    }
    if (json.length < 100) break;
    if (times.length > 0 && Math.max(...times) < windowStartMs) break;
    if (times.length > 0 && Math.min(...times) < windowStartMs) break;
  }
  return raws;
}

async function fetchRepoPages(
  repo: string,
  projectId: string,
  headers: Headers,
  fetchImpl: FetchLike,
): Promise<RawAdvisory[]> {
  const raws: RawAdvisory[] = [];
  for (let page = 1; page <= 5; page++) {
    const params = new URLSearchParams({ state: "published", per_page: "100", page: String(page) });
    let json: unknown;
    try {
      const result = await getJson(
        `${API}/repos/${repo}/security-advisories?${params}`,
        { headers },
        fetchImpl,
      );
      json = result.json;
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.startsWith("HTTP 404")) return raws;
      throw error;
    }
    if (!Array.isArray(json) || json.length === 0) break;
    for (const item of json) {
      const parsed = parseGithubAdvisory(item, projectId);
      if (parsed) raws.push(parsed);
    }
    if (json.length < 100) break;
  }
  return raws;
}

function parseVulnerability(vuln: GithubVulnerability): RawPackage[] {
  const name = vuln.package?.name?.trim() ?? "";
  if (!name) return [];
  // Repository advisories often leave ecosystem blank. The global advisory API
  // fills it in and uses first_patched_version; the repo API uses patched_versions.
  const ecosystem = vuln.package?.ecosystem?.trim() || "GitHub";
  return [
    {
      ecosystem,
      packageName: name,
      vulnerableRange: spaceComparators(vuln.vulnerable_version_range?.trim() || null),
      fixedVersion: fixedVersionFromGithub(vuln),
      source: "github",
    },
  ];
}

// Repository advisories write "<v1.8.0". The rest of the feed uses "< 1.8.0".
function spaceComparators(value: string | null): string | null {
  if (!value) return null;
  return value.replace(/(<=|>=|<|>)(?=\S)/g, "$1 ");
}

function fixedVersionFromGithub(vuln: GithubVulnerability): string | null {
  const first = vuln.first_patched_version?.trim();
  if (first) return first;
  return barePatchedVersion(vuln.patched_versions);
}

// A comparator such as ">= 1.2.3" is not a single release. Leaving it unset lets
// an exclusive range ("< 1.2.3") supply the same version without changing rows
// that already came from the global advisory database or OSV.
function barePatchedVersion(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  if (!/^v?\d[\w.+-]*$/i.test(trimmed)) return null;
  return trimmed;
}

function referencesFrom(item: GithubAdvisoryJson): string[] {
  const urls: string[] = [];
  if (Array.isArray(item.references)) {
    for (const reference of item.references) {
      if (typeof reference === "string") urls.push(reference);
      else if (isRecord(reference) && typeof reference.url === "string") urls.push(reference.url);
    }
  }
  if (item.html_url) urls.push(item.html_url);
  return urls;
}

function githubHeaders(token?: string): Headers {
  const headers = new Headers({
    accept: "application/vnd.github+json",
    "user-agent": "patchmageddon",
    "x-github-api-version": "2022-11-28",
  });
  if (token) headers.set("authorization", `Bearer ${token}`);
  return headers;
}

function cleanVector(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.startsWith("CVSS:") ? trimmed : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
