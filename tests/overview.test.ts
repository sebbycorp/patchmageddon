import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderOverview, summarize } from "../src/overview.js";
import type { Advisory, Dataset, Watchlist } from "../src/types.js";
import { loadWatchlist } from "../src/watchlist.js";

const watchlist = loadWatchlist("watchlist.json");

function advisory(overrides: Partial<Advisory> = {}): Advisory {
  return {
    id: "GHSA-TEST-TEST-TEST",
    ghsaId: "GHSA-TEST-TEST-TEST",
    cveId: "CVE-2026-00001",
    aliases: [],
    title: "Example",
    summary: "Example",
    details: "",
    severity: "high",
    cvssScore: 7.5,
    cvssVector: null,
    publishedAt: "2026-11-02T00:00:00.000Z",
    updatedAt: "2026-11-03T00:00:00.000Z",
    withdrawnAt: null,
    whatToDo: "Upgrade.",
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
    advisoryType: null,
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

describe("overview", () => {
  it("counts the fixture and charts the window", () => {
    const overview = summarize(dataset([advisory()]), watchlist);
    expect(overview.total).toBe(1);
    expect(overview.severities.high).toBe(1);
    expect(overview.severities.critical).toBe(0);
    expect(overview.thisWeek).toBe(0);
    expect(overview.weeks).toHaveLength(14);
    expect(overview.weeks.find((week) => week.start.startsWith("2026-11-02"))?.total).toBe(1);
    expect(overview.fixes).toEqual({ yes: 1, some: 0, no: 0 });
    expect(overview.projects[0]).toMatchObject({ id: "vllm", name: "vLLM", count: 1 });
    expect(overview.ecosystems).toEqual([{ name: "PyPI", count: 1 }]);
    expect(overview.categories.find((category) => category.id === "model-server")?.count).toBe(1);
    expect(overview.categories.find((category) => category.id === "sandbox")?.count).toBe(0);

    const html = renderOverview(dataset([advisory()]), watchlist);
    expect(html).toContain("Last 90 days");
    expect(html).not.toContain("style=");
    expect(html).toContain("pct-100");
    expect(html).toContain("Published each week");
    expect(html).toContain("The busiest week starts 2 Nov 2026, with 1 advisory.");
    expect(html).toContain("This week counts the 7 days before 15 Dec 2026.");
    expect(html).toContain('href="/projects/vllm/"');
    expect(html).toContain('href="/advisories/?severity=high#feed"');
    expect(html).toContain('data-feed-filter="severity"');
    expect(html).toContain("1 advisory includes a patched version for every affected package.");
    expect(html).not.toContain("<script>");
  });

  it("counts this week, partial fixes, and escapes names", () => {
    const custom: Watchlist = {
      version: 1,
      categories: [{ id: "mcp", name: "MCP <b>", description: "x" }],
      projects: [
        {
          id: "odd",
          name: "Odd <img>",
          category: "mcp",
          summary: "x",
          homepage: "https://example.com",
          repo: null,
          packages: [],
        },
      ],
    };
    const rows = [
      advisory({
        id: "A",
        publishedAt: "2026-12-14T00:00:00.000Z",
        severity: "critical",
        projectIds: ["odd"],
        affected: [
          {
            projectId: "odd",
            ecosystem: "npm <svg>",
            packageName: "left",
            vulnerableRange: null,
            fixedVersion: "1.0.0",
          },
          {
            projectId: "odd",
            ecosystem: "Go",
            packageName: "right",
            vulnerableRange: null,
            fixedVersion: null,
          },
        ],
      }),
      advisory({
        id: "B",
        publishedAt: "2026-10-01T00:00:00.000Z",
        severity: "low",
        projectIds: ["odd"],
        affected: [
          {
            projectId: "odd",
            ecosystem: "Go",
            packageName: "right",
            vulnerableRange: null,
            fixedVersion: null,
          },
        ],
      }),
    ];
    const overview = summarize(dataset(rows), custom);
    expect(overview.thisWeek).toBe(1);
    expect(overview.fixes).toEqual({ yes: 0, some: 1, no: 1 });
    expect(overview.multiEcosystem).toBe(1);
    expect(overview.projects[0]?.name).toBe("Odd <img>");

    const html = renderOverview(dataset(rows), custom);
    expect(html).toContain("Odd &lt;img&gt;");
    expect(html).toContain("MCP &lt;b&gt;");
    expect(html).toContain("npm &lt;svg&gt;");
    expect(html).not.toContain("<img>");
    expect(html).not.toContain("<svg>");
    expect(html).toContain("1 advisory names packages in more than one ecosystem.");
    expect(html).toContain("1 advisory includes a patched version for some of their packages.");
    expect(html).toContain("1 advisory includes no patched version.");
  });

  it("says when the window is empty", () => {
    const html = renderOverview(dataset([]), watchlist);
    expect(html).toContain("No advisories published in the last 90 days.");
    expect(html).not.toContain("Published each week");
  });

  it("follows the committed advisory file", () => {
    const live = JSON.parse(readFileSync("data/advisories.json", "utf8")) as Dataset;
    const listed = live.advisories.filter(
      (item) => !item.withdrawnAt && !item.title.startsWith("Duplicate Advisory"),
    );
    const html = renderOverview(live, watchlist);
    const critical = listed.filter((item) => item.severity === "critical").length;
    expect(html).toContain(`<span class="stat-n">${listed.length}</span>`);
    expect(html).toContain(`<span class="stat-n sev-critical">${critical}</span>`);
    expect(html).toContain(`Last ${live.lookbackDays} days`);
  });
});
