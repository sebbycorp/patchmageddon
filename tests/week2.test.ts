import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildSite } from "../src/build-site.js";
import { listedDataset } from "../src/listed.js";
import { inferFixedVersion } from "../src/normalize.js";
import { summarize } from "../src/overview.js";
import { needsALook, renderActivityRail, swarmNodes } from "../src/swarm.js";
import { displayTitle, looksNonEnglish, renderTitleHtml } from "../src/titles.js";
import {
  advisoryAffected,
  compareVersions,
  evaluateAffected,
  minimumSafeUpgrade,
  normalizeRange,
  upgradeCommand,
} from "../src/versions.js";
import { canonicalEcosystem } from "../src/ecosystems.js";
import { stripRepeatedAdvisorySections } from "../src/details.js";
import type { Advisory, Dataset, Watchlist } from "../src/types.js";
import { loadWatchlist } from "../src/watchlist.js";

const watchlist: Watchlist = loadWatchlist("watchlist.json");

function advisory(overrides: Partial<Advisory> = {}): Advisory {
  return {
    id: "GHSA-TEST-TEST-TEST",
    ghsaId: "GHSA-TEST-TEST-TEST",
    cveId: "CVE-2026-00001",
    aliases: [],
    title: "Example issue in the tokenizer",
    summary: "Example issue in the tokenizer",
    details: "",
    severity: "high",
    cvssScore: 7.5,
    cvssVector: null,
    publishedAt: "2026-11-02T00:00:00.000Z",
    updatedAt: "2026-11-03T00:00:00.000Z",
    withdrawnAt: null,
    whatToDo: "Upgrade to a patched release:\n- vllm (PyPI) to 0.11.1 or later.",
    affected: [
      {
        projectId: "vllm",
        ecosystem: "PyPI",
        packageName: "vllm",
        vulnerableRange: "< 0.11.1",
        fixedVersion: "0.11.1",
      },
    ],
    references: [],
    sources: ["github"],
    advisoryType: "reviewed",
    projectIds: ["vllm"],
    ...overrides,
  };
}

function dataset(advisories: Advisory[]): Dataset {
  return {
    generatedAt: "2026-12-15T00:00:00.000Z",
    lookbackDays: 90,
    windowStart: "2026-09-16T00:00:00.000Z",
    advisories,
  };
}

function build(data: Dataset): string {
  const root = mkdtempSync(join(tmpdir(), "patchmageddon-week2-"));
  const outDir = join(root, "dist");
  const og = join(root, "blank.png");
  writeFileSync(og, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  buildSite({
    dataset: data,
    watchlist,
    outDir,
    css: readFileSync("src/site.css", "utf8"),
    js: readFileSync("src/site.js", "utf8"),
    fontsDir: "assets/fonts",
    favicon: "assets/favicon.svg",
    ogImage: og,
  });
  return outDir;
}

describe("needs a look ranking", () => {
  it("ranks critical first, then no fixed version, then newest", () => {
    const rows = [
      advisory({
        id: "high-patched-new",
        severity: "high",
        publishedAt: "2026-12-14T00:00:00.000Z",
      }),
      advisory({
        id: "medium-unpatched",
        severity: "medium",
        publishedAt: "2026-12-13T00:00:00.000Z",
        affected: [
          {
            projectId: "vllm",
            ecosystem: "PyPI",
            packageName: "vllm",
            vulnerableRange: null,
            fixedVersion: null,
          },
        ],
      }),
      advisory({
        id: "critical-patched-old",
        severity: "critical",
        publishedAt: "2026-11-01T00:00:00.000Z",
      }),
      advisory({
        id: "critical-unpatched",
        severity: "critical",
        publishedAt: "2026-10-01T00:00:00.000Z",
        affected: [
          {
            projectId: "vllm",
            ecosystem: "PyPI",
            packageName: "vllm",
            vulnerableRange: "< 1.0.0",
            fixedVersion: null,
          },
        ],
      }),
      advisory({
        id: "high-unpatched",
        severity: "high",
        publishedAt: "2026-12-01T00:00:00.000Z",
        affected: [
          {
            projectId: "vllm",
            ecosystem: "PyPI",
            packageName: "vllm",
            vulnerableRange: null,
            fixedVersion: null,
          },
        ],
      }),
      advisory({
        id: "low-patched",
        severity: "low",
        publishedAt: "2026-12-15T00:00:00.000Z",
      }),
    ];
    expect(needsALook(rows).map((item) => item.id)).toEqual([
      "critical-unpatched",
      "critical-patched-old",
      "medium-unpatched",
      "high-unpatched",
      "low-patched",
    ]);
  });

  it("surfaces critical and unpatched advisories from the live dataset", () => {
    const live = listedDataset(JSON.parse(readFileSync("data/advisories.json", "utf8")) as Dataset);
    const ranked = needsALook(live.advisories);
    expect(ranked.length).toBeGreaterThan(0);
    expect(ranked.length).toBeLessThanOrEqual(5);
    expect(ranked.some((item) => item.severity === "critical")).toBe(true);
    const html = renderActivityRail(live, watchlist);
    expect(html).toContain(ranked[0]?.id ? `/advisories/${ranked[0].id}/` : "Needs a look");
    expect(html).toContain('data-feed-filter="severity"');
    expect(html).toContain('data-feed-value="critical"');
    expect(html).toContain('data-feed-filter="patch"');
    expect(html).toContain('data-feed-value="unpatched"');
  });
});

describe("minimum safe version", () => {
  it("picks the lowest version that covers every listed advisory", () => {
    const rows = [
      advisory({
        id: "A",
        affected: [
          {
            projectId: "vllm",
            ecosystem: "PyPI",
            packageName: "vllm",
            vulnerableRange: "< 0.11.1",
            fixedVersion: "0.11.1",
          },
        ],
      }),
      advisory({
        id: "B",
        affected: [
          {
            projectId: "vllm",
            ecosystem: "PyPI",
            packageName: "vllm",
            vulnerableRange: "< 0.36.0",
            fixedVersion: "0.36.0",
          },
        ],
      }),
      advisory({
        id: "C",
        affected: [
          {
            projectId: "vllm",
            ecosystem: "PyPI",
            packageName: "vllm",
            vulnerableRange: "< 0.20.0",
            fixedVersion: "0.20.0",
          },
        ],
      }),
    ];
    const upgrade = minimumSafeUpgrade(rows, "vllm");
    expect(upgrade?.version).toBe("0.36.0");
    expect(upgrade?.fixedCount).toBe(3);
    expect(upgrade?.total).toBe(3);
    expect(upgrade?.unfixedCount).toBe(0);
    expect(upgrade?.phrase).toBe("vllm 0.36.0 or later fixes 3 of 3");
  });

  it("says when some advisories still have no fix", () => {
    const rows = [
      advisory({ id: "A" }),
      advisory({
        id: "B",
        affected: [
          {
            projectId: "vllm",
            ecosystem: "PyPI",
            packageName: "vllm",
            vulnerableRange: null,
            fixedVersion: null,
          },
        ],
      }),
    ];
    const upgrade = minimumSafeUpgrade(rows, "vllm");
    expect(upgrade?.phrase).toBe("vllm 0.11.1 or later fixes 1 of 2 listed; 1 has no fix yet");
  });

  it("covers the live vLLM advisory set", () => {
    const live = listedDataset(JSON.parse(readFileSync("data/advisories.json", "utf8")) as Dataset);
    const rows = live.advisories.filter((item) => item.projectIds.includes("vllm"));
    const upgrade = minimumSafeUpgrade(rows, "vllm");
    expect(upgrade).not.toBeNull();
    expect(upgrade?.total).toBe(rows.length);
    expect(upgrade?.phrase).toMatch(/or later fixes \d+ of \d+/);
  });
});

describe("version comparison and am I affected", () => {
  it("compares semver, PEP 440, Go, and v-prefixed versions", () => {
    expect(compareVersions("0.11.1", "0.11.1")).toBe(0);
    expect(compareVersions("v1.8.0", "1.8.0")).toBe(0);
    expect(compareVersions("0.9.0", "0.11.1")).toBeLessThan(0);
    expect(compareVersions("1.113.0rc1", "1.113.6")).toBeLessThan(0);
    expect(compareVersions("0.5.4.post1", "0.5.4")).toBeGreaterThan(0);
    expect(compareVersions("1.114.0.dev1", "1.114.0")).toBeLessThan(0);
    expect(compareVersions("v0.36.0", "0.35.0")).toBeGreaterThan(0);
  });

  it("evaluates affected ranges, including spaced operators", () => {
    expect(evaluateAffected("0.11.0", [{ vulnerableRange: "< 0.11.1", fixedVersion: "0.11.1" }]).status).toBe(
      "affected",
    );
    expect(evaluateAffected("0.11.1", [{ vulnerableRange: "< 0.11.1", fixedVersion: "0.11.1" }]).status).toBe(
      "not-affected",
    );
    expect(
      evaluateAffected("0.20.0", [{ vulnerableRange: "> = 0.11.1, < 0.27.0", fixedVersion: "0.27.0" }]).status,
    ).toBe("affected");
    expect(
      evaluateAffected("0.27.0", [{ vulnerableRange: "> = 0.11.1, < 0.27.0", fixedVersion: "0.27.0" }]).status,
    ).toBe("not-affected");
    expect(evaluateAffected("1.0.9", [{ vulnerableRange: "< = 1.0.9", fixedVersion: "1.0.10" }]).status).toBe(
      "affected",
    );
    expect(evaluateAffected("2.21.0", [{ vulnerableRange: "> = 2.0.0, < = 2.20.0", fixedVersion: "2.21.0" }]).status).toBe(
      "not-affected",
    );
    expect(evaluateAffected("0.36.0", [{ vulnerableRange: "> = 0.19.0", fixedVersion: "0.32.0" }]).status).toBe(
      "not-affected",
    );
    expect(evaluateAffected("0.20.0", [{ vulnerableRange: "All versions (default config)", fixedVersion: "0.32.0" }]).status).toBe(
      "affected",
    );
  });

  it("says when a range cannot be parsed or no fix is listed", () => {
    expect(evaluateAffected("1.0.0", [{ vulnerableRange: "nightly builds", fixedVersion: null }]).status).toBe(
      "unknown",
    );
    expect(evaluateAffected("1.0.0", [{ vulnerableRange: "nightly builds", fixedVersion: null }]).message).toMatch(
      /could not be parsed|no fix/i,
    );
    expect(evaluateAffected("not-a-version", [{ vulnerableRange: "< 1.0.0", fixedVersion: "1.0.0" }]).status).toBe(
      "unknown",
    );
    const open = evaluateAffected("1.2.3", [{ vulnerableRange: ">= 1.0.0", fixedVersion: null }]);
    expect(open.status).toBe("affected");
    expect(open.message).toMatch(/no fix/i);
  });

  it("treats an advisory as affected when any package row matches", () => {
    const result = advisoryAffected("2.10.0", advisory({
      affected: [
        {
          projectId: "mcp-inspector",
          ecosystem: "npm",
          packageName: "@modelcontextprotocol/inspector",
          vulnerableRange: "< = 1.0.9",
          fixedVersion: "1.0.10",
        },
        {
          projectId: "mcp-inspector",
          ecosystem: "npm",
          packageName: "@modelcontextprotocol/inspector",
          vulnerableRange: "> = 2.0.0, < = 2.20.0",
          fixedVersion: "2.21.0",
        },
      ],
    }));
    expect(result.status).toBe("affected");
  });
});

describe("title, range, and ecosystem cleanup", () => {
  it("normalizes spaced comparison operators", () => {
    expect(normalizeRange("> = 0.11.1, < 0.27.0")).toBe(">= 0.11.1, < 0.27.0");
    expect(normalizeRange("< = 1.0.9")).toBe("<= 1.0.9");
    expect(normalizeRange("> = 2.0.0, < = 2.20.0")).toBe(">= 2.0.0, <= 2.20.0");
    expect(normalizeRange("<v1.8.0")).toBe("< v1.8.0");
    expect(inferFixedVersion(normalizeRange("> = 0.5.4.post1, < 0.5.21"), null)).toBe("0.5.21");
  });

  it("renders backticked title spans as escaped code", () => {
    expect(renderTitleHtml("Unsafe `torch.load` fallback")).toBe("Unsafe <code>torch.load</code> fallback");
    expect(renderTitleHtml("Bad `<script>` title")).toBe("Bad <code>&lt;script&gt;</code> title");
    expect(renderTitleHtml("Plain title")).toBe("Plain title");
  });

  it("translates the Chinese MCP Inspector title", () => {
    const original = "Inspector 2.20 不可信 MCP App iframe 通过焦点劫持截获宿主机密键入并回传";
    expect(looksNonEnglish(original)).toBe(true);
    expect(displayTitle(original)).toMatch(/Inspector 2\.20/i);
    expect(displayTitle(original)).not.toMatch(/[\u4e00-\u9fff]/);
    expect(looksNonEnglish("Example issue")).toBe(false);
    expect(displayTitle("Example issue")).toBe("Example issue");
  });

  it("merges envoy ecosystem variants", () => {
    expect(canonicalEcosystem("Envoy")).toBe("Envoy");
    expect(canonicalEcosystem("envoy proxy")).toBe("Envoy");
    expect(canonicalEcosystem("envoy")).toBe("Envoy");
    const overview = summarize(
      dataset([
        advisory({
          id: "E1",
          projectIds: ["envoy"],
          affected: [
            {
              projectId: "envoy",
              ecosystem: "envoy proxy",
              packageName: "Envoy",
              vulnerableRange: "< 1.40.0",
              fixedVersion: "1.40.0",
            },
          ],
        }),
        advisory({
          id: "E2",
          projectIds: ["envoy"],
          affected: [
            {
              projectId: "envoy",
              ecosystem: "envoy",
              packageName: "Envoy",
              vulnerableRange: "< 1.40.0",
              fixedVersion: "1.40.0",
            },
          ],
        }),
        advisory({
          id: "E3",
          projectIds: ["envoy"],
          affected: [
            {
              projectId: "envoy",
              ecosystem: "Envoy",
              packageName: "Envoy",
              vulnerableRange: "< 1.40.0",
              fixedVersion: "1.40.0",
            },
          ],
        }),
      ]),
      watchlist,
    );
    expect(overview.ecosystems).toEqual([{ name: "Envoy", count: 3 }]);
  });

  it("strips repeated severity and affected-version sections from details", () => {
    const details = `## Severity

- **Severity:** High

## Affected

- **Package** \`vllm\` on PyPI
- **Affected versions** \`>= 0.11.1, < 0.27.0\`

## Summary

The actual write-up stays.
`;
    const cleaned = stripRepeatedAdvisorySections(details);
    expect(cleaned).toContain("The actual write-up stays.");
    expect(cleaned).not.toMatch(/^## Severity/m);
    expect(cleaned).not.toMatch(/^## Affected/m);
  });
});

describe("upgrade commands", () => {
  it("matches the package ecosystem", () => {
    expect(upgradeCommand("PyPI", "vllm", "0.36.0")).toBe("pip install --upgrade 'vllm>=0.36.0'");
    expect(upgradeCommand("npm", "@modelcontextprotocol/inspector", "2.21.0")).toBe(
      "npm install @modelcontextprotocol/inspector@2.21.0",
    );
    expect(upgradeCommand("Go", "github.com/envoyproxy/gateway", "1.9.2")).toBe(
      "go get github.com/envoyproxy/gateway@v1.9.2",
    );
  });
});

describe("swarm nodes", () => {
  it("hides projects with no advisories", () => {
    const nodes = swarmNodes(dataset([advisory()]), watchlist);
    expect(nodes.every((node) => node.count > 0)).toBe(true);
    expect(nodes.some((node) => node.id === "ollama")).toBe(false);
    expect(nodes.some((node) => node.id === "vllm")).toBe(true);
  });
});

describe("week 2 build", () => {
  it("builds project upgrade advice, filters, copy buttons, and cleaned titles", () => {
    const rows = [
      advisory({
        id: "GHSA-AAAA-BBBB-CCCC",
        ghsaId: "GHSA-AAAA-BBBB-CCCC",
        title: "Unsafe `torch.load` fallback",
        summary: "Unsafe `torch.load` fallback",
        details: "## Severity\n\nHigh\n\n## Affected versions\n\n< 0.11.1\n\n## Summary\n\nKeep this paragraph.",
        affected: [
          {
            projectId: "vllm",
            ecosystem: "PyPI",
            packageName: "vllm",
            vulnerableRange: "> = 0.10.0, < 0.11.1",
            fixedVersion: "0.11.1",
          },
        ],
      }),
      advisory({
        id: "GHSA-DDDD-EEEE-FFFF",
        ghsaId: "GHSA-DDDD-EEEE-FFFF",
        cveId: "CVE-2026-00002",
        title: "Inspector 2.20 不可信 MCP App iframe 通过焦点劫持截获宿主机密键入并回传",
        summary: "Inspector 2.20 不可信 MCP App iframe 通过焦点劫持截获宿主机密键入并回传",
        projectIds: ["mcp-inspector"],
        affected: [
          {
            projectId: "mcp-inspector",
            ecosystem: "npm",
            packageName: "@modelcontextprotocol/inspector",
            vulnerableRange: "< = 1.0.9",
            fixedVersion: "1.0.10",
          },
        ],
      }),
    ];
    const outDir = build(dataset(rows));
    const home = readFileSync(join(outDir, "index.html"), "utf8");
    expect(home).toContain("<code>torch.load</code>");
    expect(home).not.toContain("不可信");
    expect(home).toContain("Inspector 2.20");
    expect(home).toContain("swarm-legend");
    expect(home).toContain("swarm-bars");
    expect(home).not.toContain('data-project-id="ollama"');

    const projectPage = readFileSync(join(outDir, "projects", "vllm", "index.html"), "utf8");
    expect(projectPage).toContain("data-window");
    expect(projectPage).toContain("data-patch");
    expect(projectPage).toContain("This week");
    expect(projectPage).toContain("No patch yet");
    expect(projectPage).toContain("0.11.1 or later fixes");
    expect(projectPage).toContain("Am I affected?");
    expect(projectPage).toContain("pip install --upgrade");
    const feedChunk = projectPage.split('id="feed"')[1] ?? "";
    expect(feedChunk).not.toContain(">vLLM</a>");

    const advisoryHtml = readFileSync(join(outDir, "advisories", "GHSA-AAAA-BBBB-CCCC", "index.html"), "utf8");
    expect(advisoryHtml).toContain("Am I affected?");
    expect(advisoryHtml).toContain("data-copy");
    expect(advisoryHtml).toContain("GHSA-AAAA-BBBB-CCCC");
    expect(advisoryHtml).toContain("Keep this paragraph.");
    expect(advisoryHtml).toContain("&gt;= 0.10.0, &lt; 0.11.1");
    expect(advisoryHtml).not.toContain("&gt; = 0.10.0");
    const severityHeadings = advisoryHtml.match(/<h2>Severity<\/h2>/g) ?? [];
    expect(severityHeadings.length).toBe(0);

    const projects = readFileSync(join(outDir, "projects", "index.html"), "utf8");
    expect(projects).not.toContain("The watchlist is a single file, watchlist.json.");
    expect(projects).toContain("MCP");
  });

  it("translates the live Chinese title and names active empty-state filters", () => {
    const live = JSON.parse(readFileSync("data/advisories.json", "utf8")) as Dataset;
    const outDir = build(live);
    const home = readFileSync(join(outDir, "index.html"), "utf8");
    expect(home).not.toContain("不可信 MCP App iframe");
    expect(home).toContain("data-empty");
    const js = readFileSync("src/site.js", "utf8");
    expect(js).toContain("Nothing matches");
    expect(js).toMatch(/filter/i);
  }, 20000);
});
