import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import type { Dataset, Watchlist } from "./types.js";
import { loadWatchlist } from "./watchlist.js";
import {
  renderAbout,
  renderAdvisory,
  renderAtom,
  renderHeaders,
  renderHome,
  renderNotFound,
  renderProject,
  renderProjects,
  renderPublicJson,
  renderRedirects,
  renderRss,
  renderSitemap,
} from "./render.js";

export function buildSite(options: {
  dataset: Dataset;
  watchlist: Watchlist;
  outDir: string;
  css: string;
  js: string;
  fontsDir: string;
  favicon: string;
  ogImage: string;
}): void {
  rmSync(options.outDir, { recursive: true, force: true });
  mkdirSync(options.outDir, { recursive: true });
  const cssName = hashedAsset("site", options.css, "css");
  const jsName = hashedAsset("site", options.js, "js");
  writeFile(join(options.outDir, "assets", cssName), options.css);
  writeFile(join(options.outDir, "assets", jsName), options.js);
  cpSync(options.fontsDir, join(options.outDir, "fonts"), { recursive: true });
  cpSync(options.favicon, join(options.outDir, "favicon.svg"));
  cpSync(options.ogImage, join(options.outDir, "og.png"));
  const assets = { css: `/assets/${cssName}`, js: `/assets/${jsName}` };

  writeFile(join(options.outDir, "index.html"), renderHome(options.dataset, options.watchlist, assets));
  writeFile(join(options.outDir, "about", "index.html"), renderAbout(options.dataset, assets));
  writeFile(join(options.outDir, "projects", "index.html"), renderProjects(options.dataset, options.watchlist, assets));
  for (const project of options.watchlist.projects) {
    writeFile(
      join(options.outDir, "projects", project.id, "index.html"),
      renderProject(project, options.dataset, options.watchlist, assets),
    );
  }
  for (const advisory of options.dataset.advisories) {
    writeFile(
      join(options.outDir, "advisories", advisory.id, "index.html"),
      renderAdvisory(advisory, options.watchlist, assets),
    );
  }
  writeFile(join(options.outDir, "404.html"), renderNotFound(assets));
  writeFile(join(options.outDir, "rss.xml"), renderRss(options.dataset));
  writeFile(join(options.outDir, "atom.xml"), renderAtom(options.dataset));
  writeFile(join(options.outDir, "advisories.json"), renderPublicJson(options.dataset, options.watchlist));
  const paths = [
    "/",
    "/about/",
    "/projects/",
    ...options.watchlist.projects.map((project) => `/projects/${project.id}/`),
    ...options.dataset.advisories.map((advisory) => `/advisories/${advisory.id}/`),
  ];
  writeFile(join(options.outDir, "sitemap.xml"), renderSitemap(paths));
  writeFile(join(options.outDir, "robots.txt"), "User-agent: *\nAllow: /\nSitemap: https://patchmageddon.ai/sitemap.xml\n");
  writeFile(join(options.outDir, "_headers"), renderHeaders());
  writeFile(join(options.outDir, "_redirects"), renderRedirects());
}

function hashedAsset(name: string, body: string, ext: string): string {
  const hash = createHash("sha256").update(body).digest("hex").slice(0, 10);
  return `${name}.${hash}.${ext}`;
}

function writeFile(path: string, body: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, body);
}

function main(): void {
  const dataPath = readArg("--data", "data/advisories.json");
  const watchlistPath = readArg("--watchlist", "watchlist.json");
  const outDir = readArg("--out", "dist");
  const dataset = JSON.parse(readFileSync(dataPath, "utf8")) as Dataset;
  const watchlist = loadWatchlist(watchlistPath);
  buildSite({
    dataset,
    watchlist,
    outDir,
    css: readFileSync(new URL("./site.css", import.meta.url), "utf8"),
    js: readFileSync(new URL("./site.js", import.meta.url), "utf8"),
    fontsDir: "assets/fonts",
    favicon: "assets/favicon.svg",
    ogImage: "assets/og.png",
  });
  console.error(`built ${outDir} (${dataset.advisories.length} advisories)`);
}

function readArg(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : undefined;
  return value && !value.startsWith("--") ? value : fallback;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
