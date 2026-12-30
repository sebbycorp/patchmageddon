import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildSite } from "../src/build-site.js";
import { assembleDataset } from "../src/normalize.js";
import { renderOverview, summarize } from "../src/overview.js";
import { isListedAdvisory, listedDataset } from "../src/listed.js";
import { advisoryShareTitle } from "../src/share.js";
import type { Advisory, Dataset, RawAdvisory, Watchlist } from "../src/types.js";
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
  const root = mkdtempSync(join(tmpdir(), "patchmageddon-week1-"));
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

describe("listed advisories", () => {
  it("drops duplicate stubs and withdrawn records", () => {
    expect(isListedAdvisory(advisory())).toBe(true);
    expect(
      isListedAdvisory(
        advisory({
          id: "GHSA-f623-hjm8-5wg5",
          title: "Duplicate Advisory: vLLM: Request-controlled mm_processor_kwargs.code_revision",
          summary: "Duplicate Advisory: vLLM: Request-controlled mm_processor_kwargs.code_revision",
        }),
      ),
    ).toBe(false);
    expect(isListedAdvisory(advisory({ withdrawnAt: "2026-10-27T15:36:11Z" }))).toBe(false);
  });

  it("keeps duplicate stubs and withdrawn records out of the assembled dataset", () => {
    const raw = (overrides: Partial<RawAdvisory>): RawAdvisory => ({
      ids: ["GHSA-aaaa-bbbb-cccc"],
      summary: "LangChain issue",
      details: "",
      severity: "high",
      cvssScore: null,
      cvssVector: null,
      publishedAt: "2026-11-02T00:00:00Z",
      updatedAt: "2026-11-02T00:00:00Z",
      withdrawnAt: null,
      affected: [
        {
          ecosystem: "PyPI",
          packageName: "langchain-core",
          vulnerableRange: "< 1.2.11",
          fixedVersion: "1.2.11",
          source: "github",
        },
      ],
      references: [],
      source: "github",
      advisoryType: "reviewed",
      projectHints: [],
      ...overrides,
    });
    const localWatchlist: Watchlist = {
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
    const assembled = assembleDataset(
      [
        raw({ ids: ["GHSA-aaaa-bbbb-cccc"], summary: "LangChain issue" }),
        raw({
          ids: ["GHSA-f623-hjm8-5wg5"],
          summary: "Duplicate Advisory: LangChain copy",
        }),
        raw({
          ids: ["GHSA-dddd-eeee-ffff"],
          summary: "Withdrawn LangChain issue",
          withdrawnAt: "2026-11-10T00:00:00Z",
        }),
      ],
      localWatchlist,
      new Date("2026-12-15T00:00:00Z"),
      90,
    );
    expect(assembled.advisories.map((item) => item.id)).toEqual(["GHSA-aaaa-bbbb-cccc"]);
  });
});

describe("overview triage links", () => {
  it("filters critical, high, and categories in place and leaves this week and unfixed counts unlinked", () => {
    const html = renderOverview(
      dataset([
        advisory({ id: "A", severity: "critical" }),
        advisory({
          id: "B",
          severity: "high",
          publishedAt: "2026-12-14T00:00:00.000Z",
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
      watchlist,
    );
    expect(html).toContain('data-feed-filter="severity"');
    expect(html).toContain('data-feed-value="critical"');
    expect(html).toContain('data-feed-value="high"');
    expect(html).toContain('data-feed-filter="category"');
    expect(html).toContain('href="/advisories/?severity=critical#feed"');
    expect(html).toContain('href="/advisories/?category=model-server#feed"');
    expect(html).toContain('<span class="stat-n">1</span><span class="stat-l">This week</span>');
    expect(html).not.toContain('<a class="stat" href="/?window=week#feed"');
    expect(html).toContain("1 advisory includes no patched version.");
    expect(html).not.toContain('data-feed-value="unpatched"');
  });

  it("excludes duplicate stubs from chart counts", () => {
    const live = JSON.parse(readFileSync("data/advisories.json", "utf8")) as Dataset;
    const listed = listedDataset(live);
    expect(listed.advisories.length).toBeLessThanOrEqual(live.advisories.length);
    expect(listed.advisories.length).toBeGreaterThan(0);
    expect(listed.advisories.some((item) => item.title.startsWith("Duplicate Advisory"))).toBe(false);
    expect(listed.advisories.some((item) => item.withdrawnAt)).toBe(false);
    const overview = summarize(live, watchlist);
    expect(overview.total).toBe(listed.advisories.length);
    const html = renderOverview(live, watchlist);
    expect(html).toContain(`<span class="stat-n">${listed.advisories.length}</span>`);
    expect(html).not.toContain("GHSA-f623-hjm8-5wg5");
  });
});

describe("share titles", () => {
  it("puts project, severity, and a short summary in the advisory title", () => {
    expect(advisoryShareTitle(advisory(), watchlist)).toBe(
      "vLLM · High · Example issue in the tokenizer · patchmageddon",
    );
  });
});

describe("week 1 build", () => {
  it("builds triage filters, project feeds, share cards, and a short first page", () => {
    const rows = Array.from({ length: 45 }, (_, index) =>
      advisory({
        id: `GHSA-PAGE-${String(index).padStart(4, "0")}`,
        ghsaId: `GHSA-PAGE-${String(index).padStart(4, "0")}`,
        title: `Issue ${index}`,
        summary: `Issue ${index}`,
        publishedAt: new Date(Date.UTC(2026, 10, 1 + (index % 20))).toISOString(),
        severity: index === 0 ? "critical" : "high",
        affected: [
          {
            projectId: "vllm",
            ecosystem: "PyPI",
            packageName: "vllm",
            vulnerableRange: "< 0.11.1",
            fixedVersion: index === 1 ? null : "0.11.1",
          },
        ],
      }),
    );
    rows.push(
      advisory({
        id: "GHSA-f623-hjm8-5wg5",
        ghsaId: "GHSA-f623-hjm8-5wg5",
        title: "Duplicate Advisory: vLLM copy",
        summary: "Duplicate Advisory: vLLM copy",
        withdrawnAt: "2026-10-27T15:36:11Z",
      }),
    );
    const outDir = build(dataset(rows));
    const home = readFileSync(join(outDir, "index.html"), "utf8");
    expect(home).toContain("Patch status");
    expect(home).toContain("data-board");
    expect(home).not.toContain("GHSA-f623-hjm8-5wg5");
    const feed = readFileSync(join(outDir, "advisories", "index.html"), "utf8");
    expect(feed).toContain('data-window');
    expect(feed).toContain("This week");
    expect(feed).toContain("30 days");
    expect(feed).toContain("90 days");
    expect(feed).toContain('data-patch');
    expect(feed).toContain("No fixed version yet");
    expect(feed).toContain("Show more");
    expect(feed).toContain('data-generated-at="2026-12-15T00:00:00.000Z"');
    expect(feed).not.toContain("GHSA-f623-hjm8-5wg5");
    const cards = feed.match(/data-advisory/g) ?? [];
    expect(cards.length).toBe(40);
    const index = JSON.parse(readFileSync(join(outDir, "feed-index.json"), "utf8")) as {
      advisories: { id: string }[];
    };
    expect(index.advisories).toHaveLength(45);
    expect(index.advisories.some((item) => item.id === "GHSA-f623-hjm8-5wg5")).toBe(false);

    const advisoryHtml = readFileSync(join(outDir, "advisories", "GHSA-PAGE-0000", "index.html"), "utf8");
    expect(advisoryHtml).toContain("<title>vLLM · Critical · Issue 0 · patchmageddon</title>");
    expect(advisoryHtml).toContain('property="og:title" content="vLLM · Critical · Issue 0 · patchmageddon"');
    expect(advisoryHtml).toContain("https://patchmageddon.ai/og/GHSA-PAGE-0000.png");
    expect(existsSync(join(outDir, "og", "GHSA-PAGE-0000.png"))).toBe(true);
    const png = readFileSync(join(outDir, "og", "GHSA-PAGE-0000.png"));
    expect(png.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);

    const projectPage = readFileSync(join(outDir, "projects", "vllm", "index.html"), "utf8");
    expect(projectPage).toContain("data-filters");
    expect(projectPage).toContain('data-search');
    expect(projectPage).toContain('data-severity-value="critical"');
    expect(projectPage).toContain("/projects/vllm/rss.xml");
    const projectRss = readFileSync(join(outDir, "projects", "vllm", "rss.xml"), "utf8");
    expect(projectRss).toContain("GHSA-PAGE-0000");
    expect(projectRss).not.toContain("GHSA-f623-hjm8-5wg5");
    expect(readFileSync(join(outDir, "rss.xml"), "utf8")).toContain("GHSA-PAGE-0000");
    expect(readFileSync(join(outDir, "rss.xml"), "utf8")).not.toContain("Duplicate Advisory");
  });
});
