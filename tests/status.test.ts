import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildSite } from "../src/build-site.js";
import {
  buildBoard,
  classifyProject,
  compareTiles,
  importantAdvisories,
  safeVersionLine,
  summarizeBoard,
  tileForProject,
  type ProjectTile,
} from "../src/status.js";
import type { Advisory, Dataset, Watchlist, WatchProject } from "../src/types.js";
import { minimumSafeUpgrades } from "../src/versions.js";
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

function project(id: string): WatchProject {
  const found = watchlist.projects.find((item) => item.id === id);
  if (!found) throw new Error(`missing project ${id}`);
  return found;
}

describe("status classification", () => {
  it("marks a project clear when the window is empty", () => {
    expect(classifyProject([])).toBe("clear");
  });

  it("marks no fix yet when a critical or high advisory has no patched version", () => {
    expect(
      classifyProject([
        advisory({
          severity: "critical",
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
      ]),
    ).toBe("no-fix");
    expect(
      classifyProject([
        advisory({ severity: "high" }),
        advisory({
          id: "open-high",
          severity: "high",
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
      ]),
    ).toBe("no-fix");
  });

  it("marks patch available when every critical or high advisory lists a fix", () => {
    expect(classifyProject([advisory({ severity: "critical" }), advisory({ id: "H", severity: "high" })])).toBe(
      "patch",
    );
  });

  it("marks watch when only medium, low, or unknown advisories remain", () => {
    expect(classifyProject([advisory({ severity: "medium" })])).toBe("watch");
    expect(
      classifyProject([
        advisory({
          severity: "low",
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
      ]),
    ).toBe("watch");
    expect(classifyProject([advisory({ severity: "unknown" })])).toBe("watch");
  });
});

describe("tile ordering", () => {
  it("orders no fix yet, then patch available, then watch, then clear", () => {
    const tiles = buildBoard(
      dataset([
        advisory({
          id: "watch-medium",
          severity: "medium",
          projectIds: ["ollama"],
          affected: [
            {
              projectId: "ollama",
              ecosystem: "Go",
              packageName: "github.com/ollama/ollama",
              vulnerableRange: "< 0.5.0",
              fixedVersion: "0.5.0",
            },
          ],
        }),
        advisory({
          id: "patch-high",
          severity: "high",
          publishedAt: "2026-12-01T00:00:00.000Z",
        }),
        advisory({
          id: "nofix-critical",
          severity: "critical",
          projectIds: ["langchain"],
          publishedAt: "2026-10-01T00:00:00.000Z",
          affected: [
            {
              projectId: "langchain",
              ecosystem: "PyPI",
              packageName: "langchain",
              vulnerableRange: null,
              fixedVersion: null,
            },
          ],
        }),
      ]),
      watchlist,
    );
    const statuses = tiles.map((tile) => tile.status);
    expect(statuses.indexOf("no-fix")).toBeLessThan(statuses.indexOf("patch"));
    expect(statuses.indexOf("patch")).toBeLessThan(statuses.indexOf("watch"));
    expect(statuses.indexOf("watch")).toBeLessThan(statuses.indexOf("clear"));
    expect(tiles[0]?.project.id).toBe("langchain");
    expect(tiles.some((tile) => tile.project.id === "ollama" && tile.status === "watch")).toBe(true);
    expect(tiles.some((tile) => tile.status === "clear")).toBe(true);
    expect(tiles).toHaveLength(watchlist.projects.length);
  });

  it("breaks ties by worst severity, then newest advisory", () => {
    const olderHigh = tileForProject(
      project("vllm"),
      dataset([advisory({ id: "old", severity: "high", publishedAt: "2026-10-01T00:00:00.000Z" })]),
      watchlist,
    );
    const newerHigh = tileForProject(
      project("ollama"),
      dataset([
        advisory({
          id: "new",
          severity: "high",
          publishedAt: "2026-12-01T00:00:00.000Z",
          projectIds: ["ollama"],
          affected: [
            {
              projectId: "ollama",
              ecosystem: "Go",
              packageName: "github.com/ollama/ollama",
              vulnerableRange: "< 0.5.0",
              fixedVersion: "0.5.0",
            },
          ],
        }),
      ]),
      watchlist,
    );
    const critical = tileForProject(
      project("langchain"),
      dataset([
        advisory({
          id: "crit",
          severity: "critical",
          publishedAt: "2026-09-20T00:00:00.000Z",
          projectIds: ["langchain"],
          affected: [
            {
              projectId: "langchain",
              ecosystem: "PyPI",
              packageName: "langchain",
              vulnerableRange: "< 0.3.0",
              fixedVersion: "0.3.0",
            },
          ],
        }),
      ]),
      watchlist,
    );
    const ranked = [olderHigh, newerHigh, critical].sort(compareTiles);
    expect(ranked.map((tile) => tile.project.id)).toEqual(["langchain", "ollama", "vllm"]);
  });
});

describe("important advisories and safe versions", () => {
  it("picks critical first, then no fix, then newest", () => {
    const rows = [
      advisory({ id: "high-patched-new", severity: "high", publishedAt: "2026-12-14T00:00:00.000Z" }),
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
    ];
    expect(importantAdvisories(rows).map((item) => item.id)).toEqual([
      "critical-unpatched",
      "critical-patched-old",
    ]);
  });

  it("prints a per-package safe version and upgrade command", () => {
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
            packageName: "vllm-cpu",
            vulnerableRange: "< 0.3.0",
            fixedVersion: "0.3.0",
          },
        ],
      }),
    ];
    const upgrades = minimumSafeUpgrades(rows, "vllm");
    expect(upgrades.map((item) => safeVersionLine(item))).toEqual([
      "vllm >= 0.36.0",
      "vllm-cpu >= 0.3.0",
    ]);
    expect(upgrades.find((item) => item.packageName === "vllm")?.command).toBe(
      "pip install --upgrade 'vllm>=0.36.0'",
    );
  });

  it("says when a package still has no listed fix", () => {
    const upgrades = minimumSafeUpgrades(
      [
        advisory({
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
      ],
      "vllm",
    );
    expect(safeVersionLine(upgrades[0]!)).toBe("No patched version is listed yet for vllm.");
  });
});

describe("board summary", () => {
  it("counts needs action, unfixed issues, and clear projects", () => {
    const tiles = [
      { status: "no-fix" },
      { status: "patch" },
      { status: "watch" },
      { status: "clear" },
      { status: "clear" },
    ] as ProjectTile[];
    const summary = summarizeBoard(tiles);
    expect(summary.needsAction).toBe(2);
    expect(summary.unfixed).toBe(1);
    expect(summary.clear).toBe(2);
    expect(summary.line).toBe("2 projects need action, 1 has unfixed issues, 2 clear, 1 to watch");
  });
});

describe("status board build", () => {
  it("renders the board on home and keeps the feed on /advisories/", () => {
    const root = mkdtempSync(join(tmpdir(), "patchmageddon-status-"));
    const outDir = join(root, "dist");
    const og = join(root, "blank.png");
    writeFileSync(og, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    buildSite({
      dataset: dataset([
        advisory({
          id: "GHSA-AAAA-BBBB-CCCC",
          ghsaId: "GHSA-AAAA-BBBB-CCCC",
          severity: "critical",
        }),
      ]),
      watchlist,
      outDir,
      css: readFileSync("src/site.css", "utf8"),
      js: readFileSync("src/site.js", "utf8"),
      fontsDir: "assets/fonts",
      favicon: "assets/favicon.svg",
      ogImage: og,
    });
    const home = readFileSync(join(outDir, "index.html"), "utf8");
    expect(home).toContain("Patch status");
    expect(home).toContain("How status is set");
    expect(home).toContain("No fix yet");
    expect(home).toContain("Patch available");
    expect(home).toContain("vllm &gt;= 0.11.1");
    expect(home).toContain("data-copy");
    expect(home).toContain('href="/projects/vllm/"');
    expect(home).toContain('href="/advisories/"');
    expect(home).not.toContain("334 advisories");
    expect(home).not.toContain('class="hero-n"');
    expect(home).not.toContain("swarm-legend");
    expect(home).not.toContain("Latest advisories");
    const feed = readFileSync(join(outDir, "advisories", "index.html"), "utf8");
    expect(feed).toContain("Latest advisories");
    expect(feed).toContain("Show more");
    expect(feed).toContain("GHSA-AAAA-BBBB-CCCC");
    expect(readFileSync(join(outDir, "advisories", "GHSA-AAAA-BBBB-CCCC", "index.html"), "utf8")).toContain(
      'href="/advisories/"',
    );
    expect(readFileSync(join(outDir, "sitemap.xml"), "utf8")).toContain("/advisories/");
  });
});
