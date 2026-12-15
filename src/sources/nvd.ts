import { getJson, type FetchLike } from "../http.js";
import { normalizeSeverity, usableScore } from "../normalize.js";
import type { Advisory, Severity } from "../types.js";

type NvdMetric = {
  cvssData?: { baseScore?: number; baseSeverity?: string; vectorString?: string };
};

export function parseNvdPayload(input: unknown): { score: number; vector: string | null; severity: Severity | null } | null {
  if (!isRecord(input) || !Array.isArray(input.vulnerabilities) || input.vulnerabilities.length === 0) return null;
  const first = input.vulnerabilities[0];
  if (!isRecord(first) || !isRecord(first.cve) || !isRecord(first.cve.metrics)) return null;
  const metrics = first.cve.metrics;
  const list = firstList(metrics, ["cvssMetricV31", "cvssMetricV30", "cvssMetricV40"]);
  const metric = list?.[0];
  if (!isRecord(metric)) return null;
  const data = (metric as NvdMetric).cvssData;
  const score = usableScore(data?.baseScore);
  if (score === null) return null;
  return {
    score,
    vector: data?.vectorString ?? null,
    severity: normalizeSeverity(data?.baseSeverity),
  };
}

export async function enrichWithNvd(options: {
  advisories: Advisory[];
  apiKey?: string;
  fetchImpl?: FetchLike;
  delay?: (ms: number) => Promise<void>;
  limit?: number;
}): Promise<{ enriched: number; failed: number }> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const delay = options.delay ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const limit = options.limit ?? 30;
  const headers = new Headers({ "user-agent": "patchmageddon" });
  if (options.apiKey) headers.set("apiKey", options.apiKey);
  const pause = options.apiKey ? 700 : 6_000;
  let enriched = 0;
  let failed = 0;
  const targets = options.advisories.filter((advisory) => advisory.cveId && advisory.cvssScore === null).slice(0, limit);
  for (const advisory of targets) {
    try {
      const { json } = await getJson(
        `https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${encodeURIComponent(advisory.cveId!)}`,
        { headers },
        fetchImpl,
      );
      const parsed = parseNvdPayload(json);
      if (parsed) {
        advisory.cvssScore = parsed.score;
        advisory.cvssVector = advisory.cvssVector ?? parsed.vector;
        if (advisory.severity === "unknown" && parsed.severity) advisory.severity = parsed.severity;
        if (!advisory.sources.includes("nvd")) advisory.sources.push("nvd");
        enriched += 1;
      }
    } catch {
      failed += 1;
    }
    await delay(pause);
  }
  return { enriched, failed };
}

function firstList(metrics: Record<string, unknown>, keys: string[]): unknown[] | null {
  for (const key of keys) {
    const value = metrics[key];
    if (Array.isArray(value) && value.length > 0) return value;
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
