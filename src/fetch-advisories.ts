import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { assembleDataset } from "./normalize.js";
import { fillTitleCache } from "./titles.js";
import { fetchGithubAdvisories } from "./sources/github.js";
import { enrichWithNvd } from "./sources/nvd.js";
import { fetchOsvAdvisories } from "./sources/osv.js";
import type { Dataset } from "./types.js";
import { loadWatchlist } from "./watchlist.js";

export async function collectAdvisories(options: {
  watchlistPath: string;
  lookbackDays: number;
  now?: Date;
  githubToken?: string;
  nvdEnrich?: boolean;
  nvdApiKey?: string;
}): Promise<Dataset> {
  const watchlist = loadWatchlist(options.watchlistPath);
  const now = options.now ?? new Date();
  const windowStartMs = now.getTime() - options.lookbackDays * 24 * 60 * 60 * 1000;
  const packages = watchlist.projects.flatMap((project) => project.packages);
  const [osv, github] = await Promise.all([
    fetchOsvAdvisories({ packages }),
    fetchGithubAdvisories({
      projects: watchlist.projects,
      token: options.githubToken,
      windowStartMs,
    }),
  ]);
  const dataset = assembleDataset([...osv, ...github], watchlist, now, options.lookbackDays);
  await fillTitleCache(dataset.advisories.map((advisory) => advisory.title));
  if (options.nvdEnrich) {
    const result = await enrichWithNvd({ advisories: dataset.advisories, apiKey: options.nvdApiKey });
    console.error(`nvd enriched=${result.enriched} failed=${result.failed}`);
  }
  const byProject = new Map<string, number>();
  for (const advisory of dataset.advisories) {
    for (const projectId of advisory.projectIds) byProject.set(projectId, (byProject.get(projectId) ?? 0) + 1);
  }
  const summary = [...byProject.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([projectId, count]) => `${projectId}=${count}`)
    .join(" ");
  console.error(
    `osv=${osv.length} github=${github.length} kept=${dataset.advisories.length} windowDays=${options.lookbackDays} ${summary}`,
  );
  return dataset;
}

export function writeDatasetIfChanged(path: string, dataset: Dataset): boolean {
  const nextBody = canonicalAdvisories(dataset);
  if (existsSync(path)) {
    try {
      const current = JSON.parse(readFileSync(path, "utf8")) as Dataset;
      if (canonicalAdvisories(current) === nextBody) return false;
    } catch {
      // Replace an unreadable file.
    }
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(dataset, null, 2)}\n`);
  return true;
}

function canonicalAdvisories(dataset: Dataset): string {
  return JSON.stringify({
    lookbackDays: dataset.lookbackDays,
    advisories: dataset.advisories,
  });
}

async function main(): Promise<void> {
  const lookbackDays = Number(readArg("--lookback-days", "90"));
  if (!Number.isFinite(lookbackDays) || lookbackDays < 1) {
    throw new Error("--lookback-days must be a positive number.");
  }
  const out = readArg("--out", "data/advisories.json");
  const watchlistPath = readArg("--watchlist", "watchlist.json");
  const nvdEnrich = process.env.NVD_ENRICH === "1" || Boolean(process.env.NVD_API_KEY);
  const dataset = await collectAdvisories({
    watchlistPath,
    lookbackDays,
    githubToken: process.env.GITHUB_TOKEN || undefined,
    nvdEnrich,
    nvdApiKey: process.env.NVD_API_KEY || undefined,
  });
  const wrote = writeDatasetIfChanged(out, dataset);
  console.error(wrote ? `wrote ${out}` : `unchanged ${out}`);
}

function readArg(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : undefined;
  return value && !value.startsWith("--") ? value : fallback;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
