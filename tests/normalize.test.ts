import { describe, expect, it } from "vitest";
import { assembleDataset, buildWhatToDo, inferFixedVersion, inWindow, normalizeSeverity, rangesFromEvents, severityFromCvss } from "../src/normalize.js";
import { parseGithubAdvisory } from "../src/sources/github.js";
import { parseOsvVulnerability } from "../src/sources/osv.js";
import { parseNvdPayload } from "../src/sources/nvd.js";
import type { RawAdvisory, Watchlist } from "../src/types.js";
import { validateWatchlist } from "../src/watchlist.js";
import { redirectTarget } from "../worker/www-redirect.js";

const watchlist: Watchlist = {
  version: 1,
  categories: [{ id: "framework", name: "Agent frameworks", description: "Frameworks." }],
  projects: [
    {
      id: "langchain",
      name: "LangChain",
      category: "framework",
      summary: "Library.",
      homepage: "https://example.com/langchain",
      repo: "langchain-ai/langchain",
      packages: [{ ecosystem: "PyPI", name: "langchain-core" }],
    },
  ],
};

describe("severity and ranges", () => {
  it("maps vendor labels and CVSS scores", () => {
    expect(normalizeSeverity("MODERATE")).toBe("medium");
    expect(normalizeSeverity("critical")).toBe("critical");
    expect(severityFromCvss(9.1)).toBe("critical");
    expect(severityFromCvss(0)).toBeNull();
  });

  it("reads OSV introduced and fixed events", () => {
    expect(rangesFromEvents([{ introduced: "0" }, { fixed: "1.2.11" }])).toEqual([
      { vulnerableRange: "< 1.2.11", fixedVersion: "1.2.11" },
    ]);
    expect(rangesFromEvents([{ introduced: "1.0.0" }, { fixed: "1.2.0" }, { introduced: "2.0.0" }, { last_affected: "2.1.0" }])).toEqual([
      { vulnerableRange: ">= 1.0.0, < 1.2.0", fixedVersion: "1.2.0" },
      { vulnerableRange: ">= 2.0.0, <= 2.1.0", fixedVersion: null },
    ]);
  });

  it("reads a fixed version from an exclusive upper bound", () => {
    expect(inferFixedVersion(">= 0.5.4.post1, < 0.5.21", null)).toBe("0.5.21");
    expect(inferFixedVersion("<= 1.2.0", null)).toBeNull();
    expect(inferFixedVersion("< 1.2.11", "1.2.11")).toBe("1.2.11");
  });

  it("writes an upgrade line from fixed versions", () => {
    const text = buildWhatToDo([
      {
        projectId: "langchain",
        ecosystem: "PyPI",
        packageName: "langchain-core",
        vulnerableRange: "< 1.2.11",
        fixedVersion: "1.2.11",
      },
    ]);
    expect(text).toContain("Upgrade to a patched release:");
    expect(text).toContain("langchain-core (PyPI) to 1.2.11 or later.");
    expect(text).not.toContain("—");
  });

  it("keeps advisories inside the lookback window", () => {
    const now = new Date("2026-12-15T00:00:00Z");
    expect(inWindow("2026-10-01T00:00:00Z", now, 90)).toBe(true);
    expect(inWindow("2026-01-01T00:00:00Z", now, 90)).toBe(false);
  });
});

describe("dedupe", () => {
  it("merges GitHub and OSV records that share a GHSA id", () => {
    const github = parseGithubAdvisory(
      {
        ghsa_id: "GHSA-2g6r-c272-w58r",
        cve_id: "CVE-2026-26013",
        summary: "LangChain affected by SSRF via image token counting",
        description: "Longer write-up from GitHub.",
        severity: "low",
        published_at: "2026-10-20T00:00:00Z",
        updated_at: "2026-10-21T00:00:00Z",
        references: ["https://github.com/advisories/GHSA-2g6r-c272-w58r"],
        cvss_severities: { cvss_v3: { score: 3.7, vector_string: "CVSS:3.1/AV:N" } },
        vulnerabilities: [
          {
            package: { ecosystem: "pip", name: "langchain-core" },
            vulnerable_version_range: "< 1.2.11",
            first_patched_version: "1.2.11",
          },
        ],
      },
      null,
    );
    const osv = parseOsvVulnerability({
      id: "GHSA-2g6r-c272-w58r",
      summary: "OSV summary that should lose to GitHub",
      details: "OSV details.",
      aliases: ["CVE-2026-26013"],
      published: "2026-10-20T00:00:00Z",
      modified: "2026-10-22T00:00:00Z",
      references: [{ url: "https://osv.dev/vulnerability/GHSA-2g6r-c272-w58r" }],
      database_specific: { severity: "LOW" },
      affected: [
        {
          package: { ecosystem: "PyPI", name: "langchain-core" },
          ranges: [{ type: "ECOSYSTEM", events: [{ introduced: "0" }, { fixed: "1.2.11" }] }],
        },
      ],
    });
    expect(github && osv).toBeTruthy();
    const dataset = assembleDataset([github as RawAdvisory, osv as RawAdvisory], watchlist, new Date("2026-12-15T00:00:00Z"), 90);
    expect(dataset.advisories).toHaveLength(1);
    const advisory = dataset.advisories[0]!;
    expect(advisory.id).toBe("GHSA-2g6r-c272-w58r");
    expect(advisory.cveId).toBe("CVE-2026-26013");
    expect(advisory.summary).toContain("SSRF");
    expect(advisory.sources.sort()).toEqual(["github", "osv"]);
    expect(advisory.references).toContain("https://osv.dev/vulnerability/GHSA-2g6r-c272-w58r");
    expect(advisory.affected[0]?.fixedVersion).toBe("1.2.11");
    expect(advisory.projectIds).toEqual(["langchain"]);
    expect(advisory.cvssScore).toBe(3.7);
  });

  it("drops advisories outside the window", () => {
    const raw = parseOsvVulnerability({
      id: "GHSA-aaaa-bbbb-cccc",
      summary: "Old issue",
      published: "2024-01-01T00:00:00Z",
      affected: [
        {
          package: { ecosystem: "PyPI", name: "langchain-core" },
          ranges: [{ type: "ECOSYSTEM", events: [{ introduced: "0" }, { fixed: "1.0.0" }] }],
        },
      ],
    });
    const dataset = assembleDataset([raw as RawAdvisory], watchlist, new Date("2026-12-15T00:00:00Z"), 90);
    expect(dataset.advisories).toHaveLength(0);
  });
});

describe("repository advisories", () => {
  const agentgateway: Watchlist = {
    version: 1,
    categories: [{ id: "gateway", name: "Gateways", description: "Gateways." }],
    projects: [
      {
        id: "agentgateway",
        name: "agentgateway",
        category: "gateway",
        summary: "Proxy.",
        homepage: "https://agentgateway.dev",
        repo: "agentgateway/agentgateway",
        packages: [{ ecosystem: "Go", name: "github.com/agentgateway/agentgateway" }],
      },
    ],
  };

  function repoAdvisory(patched: string, range = "<v1.8.0") {
    return parseGithubAdvisory(
      {
        ghsa_id: "GHSA-cmpv-28qp-fqjm",
        summary: "AgentgatewayBackend policies allow cross-namespace backends without ReferenceGrant",
        description: "This issue is resolved in v1.8.0 and later.",
        severity: "medium",
        published_at: "2026-12-01T00:04:03Z",
        html_url: "https://github.com/agentgateway/agentgateway/security/advisories/GHSA-cmpv-28qp-fqjm",
        vulnerabilities: [
          {
            package: { ecosystem: "", name: "Agentgateway" },
            vulnerable_version_range: range,
            patched_versions: patched,
          },
        ],
      },
      "agentgateway",
    );
  }

  it("keeps an empty ecosystem and a bare patched_versions value", () => {
    const parsed = repoAdvisory("v1.8.0");
    expect(parsed?.affected).toEqual([
      {
        ecosystem: "GitHub",
        packageName: "Agentgateway",
        vulnerableRange: "< v1.8.0",
        fixedVersion: "v1.8.0",
        source: "github",
      },
    ]);
    const dataset = assembleDataset([parsed as RawAdvisory], agentgateway, new Date("2026-12-15T00:00:00Z"), 90);
    const advisory = dataset.advisories[0]!;
    expect(advisory.affected).toEqual([
      {
        projectId: "agentgateway",
        ecosystem: "GitHub",
        packageName: "agentgateway/agentgateway",
        vulnerableRange: "< v1.8.0",
        fixedVersion: "v1.8.0",
      },
    ]);
    expect(advisory.whatToDo).toContain("agentgateway/agentgateway (GitHub) to v1.8.0 or later.");
    expect(advisory.whatToDo).toContain("Affected versions: < v1.8.0.");
    expect(advisory.whatToDo).not.toContain("No patched version is listed yet.");
  });

  it("reads the fixed version from an exclusive range when patched_versions is blank", () => {
    const parsed = repoAdvisory("");
    expect(parsed?.affected[0]?.fixedVersion).toBeNull();
    const dataset = assembleDataset([parsed as RawAdvisory], agentgateway, new Date("2026-12-15T00:00:00Z"), 90);
    expect(dataset.advisories[0]?.affected[0]).toMatchObject({
      packageName: "agentgateway/agentgateway",
      vulnerableRange: "< v1.8.0",
      fixedVersion: "v1.8.0",
    });
  });

  it("prefers first_patched_version and does not replace a range fix with a comparator", () => {
    const global = parseGithubAdvisory(
      {
        ghsa_id: "GHSA-2g6r-c272-w58r",
        summary: "LangChain affected by SSRF via image token counting",
        published_at: "2026-10-20T00:00:00Z",
        vulnerabilities: [
          {
            package: { ecosystem: "pip", name: "langchain-core" },
            vulnerable_version_range: "< 1.2.11",
            first_patched_version: "1.2.11",
            patched_versions: ">= 9.9.9",
          },
        ],
      },
      null,
    );
    const repoConstraint = parseGithubAdvisory(
      {
        ghsa_id: "GHSA-2g6r-c272-w58r",
        summary: "LangChain affected by SSRF via image token counting",
        published_at: "2026-10-20T00:00:00Z",
        vulnerabilities: [
          {
            package: { ecosystem: "pip", name: "langchain-core" },
            vulnerable_version_range: "< 1.2.11",
            patched_versions: ">= 1.2.11",
          },
        ],
      },
      null,
    );
    expect(global?.affected[0]?.fixedVersion).toBe("1.2.11");
    expect(repoConstraint?.affected[0]?.fixedVersion).toBeNull();
    const dataset = assembleDataset(
      [global as RawAdvisory, repoConstraint as RawAdvisory],
      watchlist,
      new Date("2026-12-15T00:00:00Z"),
      90,
    );
    expect(dataset.advisories).toHaveLength(1);
    expect(dataset.advisories[0]?.affected).toEqual([
      {
        projectId: "langchain",
        ecosystem: "PyPI",
        packageName: "langchain-core",
        vulnerableRange: "< 1.2.11",
        fixedVersion: "1.2.11",
      },
    ]);
  });
});

describe("parsers", () => {
  it("ignores a zero CVSS score with no vector", () => {
    const parsed = parseGithubAdvisory(
      {
        ghsa_id: "GHSA-aaaa-bbbb-cccc",
        summary: "Example",
        published_at: "2026-11-01T00:00:00Z",
        cvss_severities: { cvss_v3: { score: 0, vector_string: null }, cvss_v4: { score: 5.7, vector_string: "CVSS:4.0/AV:L" } },
        vulnerabilities: [],
      },
      "langchain",
    );
    expect(parsed?.cvssScore).toBe(5.7);
    expect(parsed?.projectHints).toEqual(["langchain"]);
  });

  it("reads an NVD CVSS v3.1 score", () => {
    const parsed = parseNvdPayload({
      vulnerabilities: [
        {
          cve: {
            metrics: {
              cvssMetricV31: [{ cvssData: { baseScore: 7.5, baseSeverity: "HIGH", vectorString: "CVSS:3.1/AV:N" } }],
            },
          },
        },
      ],
    });
    expect(parsed).toEqual({ score: 7.5, vector: "CVSS:3.1/AV:N", severity: "high" });
  });
});

describe("watchlist", () => {
  it("rejects a duplicate project id", () => {
    expect(() =>
      validateWatchlist({
        version: 1,
        categories: [{ id: "mcp", name: "MCP", description: "SDKs." }],
        projects: [
          { id: "mcp", name: "A", category: "mcp", summary: "A.", homepage: "https://example.com", repo: null, packages: [{ ecosystem: "npm", name: "a" }] },
          { id: "mcp", name: "B", category: "mcp", summary: "B.", homepage: "https://example.com", repo: null, packages: [{ ecosystem: "npm", name: "b" }] },
        ],
      }),
    ).toThrow(/Duplicate project id/);
  });
});

describe("www redirect", () => {
  it("sends www and the preview host to the apex", () => {
    expect(redirectTarget("https://www.patchmageddon.ai/advisories/GHSA-aaaa-bbbb-cccc/?q=1")).toBe(
      "https://patchmageddon.ai/advisories/GHSA-aaaa-bbbb-cccc/?q=1",
    );
    expect(redirectTarget("http://patchmageddon-www.example.workers.dev/about/")).toBe("https://patchmageddon.ai/about/");
  });
});
