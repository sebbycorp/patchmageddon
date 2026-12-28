import { escapeHtml, formatDate } from "./format.js";
import { categoryIcon, icon } from "./icons.js";
import { listedDataset } from "./listed.js";
import { renderTitleHtml } from "./titles.js";
import type { Advisory, Dataset, Severity, Watchlist } from "./types.js";

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  unknown: 1,
};

export type SwarmNode = {
  id: string;
  name: string;
  category: string;
  count: number;
  severity: Severity;
};

export function advisoryIsUnpatched(advisory: Advisory): boolean {
  return advisory.affected.length === 0 || advisory.affected.every((row) => !row.fixedVersion);
}

export function needsALook(advisories: Advisory[], limit = 5): Advisory[] {
  return [...advisories]
    .sort((a, b) => {
      const critical = Number(b.severity === "critical") - Number(a.severity === "critical");
      if (critical !== 0) return critical;
      const unpatched = Number(advisoryIsUnpatched(b)) - Number(advisoryIsUnpatched(a));
      if (unpatched !== 0) return unpatched;
      const delta = Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
      if (delta !== 0) return delta;
      return a.id.localeCompare(b.id);
    })
    .slice(0, limit);
}

export function swarmNodes(dataset: Dataset, watchlist: Watchlist): SwarmNode[] {
  dataset = listedDataset(dataset);
  return watchlist.projects
    .map((project) => {
      const matched = dataset.advisories.filter((advisory) => advisory.projectIds.includes(project.id));
      const severity = matched.reduce<Severity>((worst, advisory) => {
        return SEVERITY_RANK[advisory.severity] > SEVERITY_RANK[worst] ? advisory.severity : worst;
      }, "unknown");
      return {
        id: project.id,
        name: project.name,
        category: project.category,
        count: matched.length,
        severity: matched.length === 0 ? "unknown" : severity,
      };
    })
    .filter((node) => node.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function renderHero(dataset: Dataset, watchlist: Watchlist): string {
  dataset = listedDataset(dataset);
  const nodes = swarmNodes(dataset, watchlist);
  const payload = escapeHtml(JSON.stringify({ nodes }));
  const max = nodes.reduce((peak, node) => Math.max(peak, node.count), 0);
  const bars = nodes
    .map((node) => {
      const width = max > 0 ? Math.max(8, Math.round((node.count / max) * 100)) : 0;
      return `<li>
        <a class="swarm-bar" href="/?project=${escapeHtml(node.id)}#feed" data-feed-filter="project" data-feed-value="${escapeHtml(node.id)}" data-project-id="${escapeHtml(node.id)}">
          <span class="swarm-bar-name">${escapeHtml(node.name)}</span>
          <span class="swarm-bar-track" aria-hidden="true"><span class="swarm-bar-fill sev-${escapeHtml(node.severity)} pct-${width}"></span></span>
          <span class="swarm-bar-n">${node.count}</span>
        </a>
      </li>`;
    })
    .join("");
  return `<section class="hero" aria-labelledby="hero-heading">
    <div class="hero-copy">
      <h1 id="hero-heading"><span class="hero-n">${dataset.advisories.length}</span> <span class="hero-label">advisories in the window</span></h1>
      <p class="lede">What to patch in the agent stack.</p>
      <p class="status"><span class="live-dot" aria-hidden="true"></span> Updated ${escapeHtml(formatDate(dataset.generatedAt))}. Since ${escapeHtml(formatDate(dataset.windowStart))}. <a href="/rss.xml">RSS</a>, <a href="/advisories.json">JSON</a>.</p>
    </div>
    <div class="swarm-stage">
      <canvas id="swarm" class="swarm-canvas" width="720" height="520" role="img" aria-label="Watchlist projects plotted as glowing nodes. Select a node to filter the feed."></canvas>
      <ol class="swarm-bars" aria-label="Projects ranked by advisory count">${bars}</ol>
      <ul class="swarm-legend">
        <li><span class="dot sev-critical" aria-hidden="true"></span>Critical or high</li>
        <li><span class="dot sev-medium" aria-hidden="true"></span>Medium</li>
        <li><span class="dot sev-low" aria-hidden="true"></span>Low</li>
        <li><span class="dot sev-unknown" aria-hidden="true"></span>Unknown</li>
      </ul>
      <div class="swarm-tip" data-swarm-tip hidden></div>
      <div id="swarm-data" hidden>${payload}</div>
    </div>
  </section>`;
}

export function renderActivityRail(dataset: Dataset, watchlist: Watchlist): string {
  dataset = listedDataset(dataset);
  const urgent = needsALook(dataset.advisories);
  const unpatched = dataset.advisories.filter(advisoryIsUnpatched).length;
  const critical = dataset.advisories.filter((item) => item.severity === "critical").length;
  const high = dataset.advisories.filter((item) => item.severity === "high").length;
  const items = urgent.map((advisory) => railItem(advisory, watchlist)).join("");
  const categories = watchlist.categories
    .map((category) => {
      const count = dataset.advisories.filter((advisory) =>
        advisory.projectIds.some((id) => watchlist.projects.find((project) => project.id === id)?.category === category.id),
      ).length;
      return { category, count };
    })
    .sort((a, b) => b.count - a.count || a.category.name.localeCompare(b.category.name))
    .map(
      ({ category, count }) => `<li>
        <a class="rail-link" href="/?category=${escapeHtml(category.id)}#feed" data-feed-filter="category" data-feed-value="${escapeHtml(category.id)}">
          <span class="rail-ico">${categoryIcon(category.id)}</span>
          <span class="rail-name">${escapeHtml(category.name)}</span>
          <span class="rail-n">${count}</span>
        </a>
      </li>`,
    )
    .join("");
  return `<aside class="rail" aria-labelledby="rail-heading">
    <div class="rail-head">
      <h2 id="rail-heading">Triage</h2>
      <p class="rail-mission">Patch the agent stack</p>
    </div>
    <ol class="rail-activity">
      <li>
        <span class="rail-dot rail-dot-live" aria-hidden="true"></span>
        <span class="rail-ico">${icon("pulse", "icon icon-cyan")}</span>
        <span>Feed refreshed ${escapeHtml(formatDate(dataset.generatedAt))}</span>
      </li>
      <li>
        <span class="rail-dot rail-dot-amber" aria-hidden="true"></span>
        <span class="rail-ico">${icon("alert", "icon icon-amber")}</span>
        <span><a href="/?severity=critical#feed" data-feed-filter="severity" data-feed-value="critical">${critical} critical</a>, ${high} high</span>
      </li>
      <li>
        <span class="rail-dot rail-dot-ice" aria-hidden="true"></span>
        <span class="rail-ico">${icon("patch", "icon icon-teal")}</span>
        <span><a href="/?patch=unpatched#feed" data-feed-filter="patch" data-feed-value="unpatched">${unpatched} with no fixed version</a></span>
      </li>
    </ol>
    <h3 class="rail-sub">Needs a look</h3>
    ${urgent.length === 0 ? `<p class="rail-empty">No advisories in this window.</p>` : `<ul class="rail-urgent">${items}</ul>`}
    <h3 class="rail-sub">Categories</h3>
    <ul class="rail-cats">${categories}</ul>
  </aside>`;
}

function railItem(advisory: Advisory, watchlist: Watchlist): string {
  const project = watchlist.projects.find((item) => item.id === advisory.projectIds[0]);
  const tone = advisory.severity === "critical" ? "amber" : "ice";
  return `<li>
    <a href="/advisories/${escapeHtml(advisory.id)}/">
      <span class="rail-dot rail-dot-${tone}" aria-hidden="true"></span>
      <span class="rail-urgent-main">
        <strong>${renderTitleHtml(advisory.title)}</strong>
        <span>${escapeHtml(project?.name ?? advisory.projectIds[0] ?? "Advisory")} · ${escapeHtml(advisory.severity)} · ${escapeHtml(formatDate(advisory.publishedAt))}</span>
      </span>
    </a>
  </li>`;
}

