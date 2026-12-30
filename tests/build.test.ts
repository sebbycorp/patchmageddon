import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildSite } from "../src/build-site.js";
import type { Dataset, Watchlist } from "../src/types.js";
import { loadWatchlist } from "../src/watchlist.js";

const watchlist: Watchlist = loadWatchlist("watchlist.json");

const dataset: Dataset = {
  generatedAt: "2026-12-15T00:00:00.000Z",
  lookbackDays: 90,
  windowStart: "2026-09-16T00:00:00.000Z",
  advisories: [
    {
      id: "GHSA-TEST-TEST-TEST",
      ghsaId: "GHSA-TEST-TEST-TEST",
      cveId: "CVE-2026-00001",
      aliases: [],
      title: "Example <script> alert",
      summary: "Example <script>alert(1)</script> in the summary",
      details: "Details with <b>html</b>.",
      severity: "high",
      cvssScore: 7.5,
      cvssVector: "CVSS:3.1/AV:N",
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
      references: ["https://github.com/advisories/GHSA-TEST-TEST-TEST"],
      sources: ["github", "osv"],
      advisoryType: "reviewed",
      projectIds: ["vllm"],
    },
  ],
};

describe("static build", () => {
  it("writes the feed, an advisory page, RSS, and escaped text", () => {
    const root = mkdtempSync(join(tmpdir(), "patchmageddon-"));
    const outDir = join(root, "dist");
    const css = readFileSync("src/site.css", "utf8");
    const js = readFileSync("src/site.js", "utf8");
    const og = join(root, "blank.png");
    writeFileSync(og, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    buildSite({
      dataset,
      watchlist,
      outDir,
      css,
      js,
      fontsDir: "assets/fonts",
      favicon: "assets/favicon.svg",
      ogImage: og,
    });
    const home = readFileSync(join(outDir, "index.html"), "utf8");
    expect(home).toContain("Patch status for the AI agent stack.");
    expect(home).toContain("data-theme=\"dark\"");
    expect(home).toContain("vLLM");
    expect(home).toContain("Patch available");
    const feed = readFileSync(join(outDir, "advisories", "index.html"), "utf8");
    expect(feed).toContain("Published each week");
    expect(feed).toContain("Latest advisories");
    expect(feed).toContain('id="feed"');
    expect(feed).toContain("&lt;script&gt;");
    expect(feed).not.toContain("<script>alert");
    const advisory = readFileSync(join(outDir, "advisories", "GHSA-TEST-TEST-TEST", "index.html"), "utf8");
    expect(advisory).toContain("What it means");
    expect(advisory).toContain("callout");
    expect(advisory).toContain("What to do");
    expect(advisory).toContain("0.11.1");
    expect(advisory).toContain("vLLM · High ·");
    expect(advisory).toContain('property="og:title"');
    expect(advisory).toContain("&lt;b&gt;html&lt;/b&gt;");
    const rss = readFileSync(join(outDir, "rss.xml"), "utf8");
    expect(rss).toContain("<item>");
    expect(rss).toContain("GHSA-TEST-TEST-TEST");
    const api = JSON.parse(readFileSync(join(outDir, "advisories.json"), "utf8")) as { count: number; advisories: { url: string }[] };
    expect(api.count).toBe(1);
    expect(api.advisories[0]?.url).toBe("https://patchmageddon.ai/advisories/GHSA-TEST-TEST-TEST/");
    const projectPage = readFileSync(join(outDir, "projects", "vllm", "index.html"), "utf8");
    expect(projectPage).toContain("Example");
    expect(projectPage).toContain("meter");
    expect(readFileSync(join(outDir, "about", "index.html"), "utf8")).toContain("watchlist.json");
    expect(readFileSync(join(outDir, "404.html"), "utf8")).toContain("Page not found");
    expect(readFileSync(join(outDir, "_redirects"), "utf8")).toContain("/rss.xml");
  });
});

describe("committed watchlist", () => {
  it("loads the repo watchlist", () => {
    expect(watchlist.projects.length).toBeGreaterThan(20);
    expect(watchlist.projects.some((project) => project.id === "langchain")).toBe(true);
    expect(watchlist.projects.some((project) => project.id === "envoy")).toBe(true);
  });
});
