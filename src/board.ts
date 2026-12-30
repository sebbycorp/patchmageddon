import { escapeHtml, formatDate } from "./format.js";
import { categoryIcon, icon } from "./icons.js";
import { listedDataset } from "./listed.js";
import { labelSeverity } from "./share.js";
import {
  STATUS_LABEL,
  buildBoard,
  needsAction,
  safeVersionLine,
  summarizeBoard,
  type ProjectTile,
} from "./status.js";
import { renderTitleHtml } from "./titles.js";
import type { Dataset, Watchlist } from "./types.js";

export function renderStatusBoard(dataset: Dataset, watchlist: Watchlist): string {
  dataset = listedDataset(dataset);
  const tiles = buildBoard(dataset, watchlist);
  const summary = summarizeBoard(tiles);
  return `
    <section class="board" data-board aria-labelledby="board-heading">
      <header class="board-head">
        <h1 id="board-heading">Patch status</h1>
        <p class="lede">Patch status for the AI agent stack. One tile per watched project: clear, or what to run.</p>
        <p class="status board-refreshed"><span class="live-dot" aria-hidden="true"></span> Last refreshed ${escapeHtml(formatDate(dataset.generatedAt))}. Window since ${escapeHtml(formatDate(dataset.windowStart))}.</p>
        <p class="board-summary" data-board-summary>${escapeHtml(summary.line)}.</p>
        <p class="board-links"><a href="/advisories/">Full advisory feed</a> · <a href="/rss.xml">RSS</a> · <a href="/advisories.json">JSON</a></p>
      </header>
      ${renderLegend()}
      ${renderBoardControls(watchlist)}
      <p class="shown" data-board-shown>${tiles.length} ${tiles.length === 1 ? "project" : "projects"}</p>
      <p class="empty" data-board-empty hidden>No projects match. Clear the search or choose All.</p>
      <ol class="board-grid" data-board-grid>
        ${tiles.map(renderTile).join("\n")}
      </ol>
    </section>
  `;
}

function renderLegend(): string {
  return `<aside class="board-legend" aria-labelledby="legend-heading">
    <h2 id="legend-heading">How status is set</h2>
    <ul>
      <li><span class="status-pill status-no-fix">No fix yet</span> A critical or high advisory has no patched version.</li>
      <li><span class="status-pill status-patch">Patch available</span> Critical or high issues are fixed in a newer version.</li>
      <li><span class="status-pill status-watch">Watch</span> Only medium, low, or unknown advisories in the window.</li>
      <li><span class="status-pill status-clear">Clear</span> No advisories in the current window.</li>
    </ul>
    <p>Needs action means No fix yet or Patch available. Tiles sort by that urgency, then worst severity, then newest advisory.</p>
  </aside>`;
}

function renderBoardControls(watchlist: Watchlist): string {
  const statuses = [
    { id: "all", label: "All" },
    { id: "action", label: "Needs action" },
    { id: "clear", label: "Clear" },
  ];
  const statusButtons = statuses
    .map(
      (item) =>
        `<button type="button" data-board-status="${item.id}" aria-pressed="${item.id === "all" ? "true" : "false"}">${item.label}</button>`,
    )
    .join("");
  const categoryButtons = [`<button type="button" data-board-category="all" aria-pressed="true">All categories</button>`]
    .concat(
      watchlist.categories.map(
        (category) =>
          `<button type="button" data-board-category="${escapeHtml(category.id)}" aria-pressed="false">${escapeHtml(category.name)}</button>`,
      ),
    )
    .join("");
  return `<form class="board-controls" data-board-filters action="/" method="get">
    <noscript class="noscript">Search and chips need JavaScript. The full board is listed below.</noscript>
    <label class="field board-search"><span>${icon("search", "icon icon-cyan")} Project</span><input type="search" name="q" data-board-search placeholder="Project name" autocomplete="off"></label>
    <div>
      <div class="seg-label" id="board-status-label">${icon("patch", "icon icon-teal")} Status</div>
      <div class="seg" role="group" aria-labelledby="board-status-label">${statusButtons}</div>
    </div>
    <div>
      <div class="seg-label" id="board-category-label">${icon("filter", "icon icon-ice")} Category</div>
      <div class="seg" role="group" aria-labelledby="board-category-label">${categoryButtons}</div>
    </div>
  </form>`;
}

function renderTile(tile: ProjectTile): string {
  const href = `/projects/${escapeHtml(tile.project.id)}/`;
  const search = `${tile.project.name} ${tile.project.id} ${tile.categoryName}`.toLowerCase();
  const action = needsAction(tile.status) ? "yes" : "no";
  return `<li class="board-tile status-${tile.status}" data-board-tile data-status="${tile.status}" data-action="${action}" data-category="${escapeHtml(tile.project.category)}" data-search="${escapeHtml(search)}">
    <div class="tile-top">
      <span class="status-pill status-${tile.status}">${escapeHtml(STATUS_LABEL[tile.status])}</span>
      <span class="tile-category">${categoryIcon(tile.project.category)} ${escapeHtml(tile.categoryName)}</span>
    </div>
    <h2 class="tile-name"><a class="tile-hit" href="${href}">${escapeHtml(tile.project.name)}</a></h2>
    ${tile.status === "clear" ? `<p class="tile-clear">No advisories in the current window.</p>` : renderTileBody(tile)}
  </li>`;
}

function renderTileBody(tile: ProjectTile): string {
  const worst = tile.worstSeverity
    ? `<span class="pill sev-${tile.worstSeverity}">${escapeHtml(labelSeverity(tile.worstSeverity))}</span>`
    : "";
  const counts = `${tile.criticalCount} critical, ${tile.highCount} high`;
  const newest = tile.newestAt
    ? `<time datetime="${escapeHtml(tile.newestAt)}">${escapeHtml(formatDate(tile.newestAt))}</time>`
    : "";
  return `
    <p class="tile-meta">${worst}<span>${escapeHtml(counts)}</span>${newest ? `<span>Newest ${newest}</span>` : ""}</p>
    ${renderRunVersions(tile)}
    ${renderImportant(tile)}
  `;
}

function renderRunVersions(tile: ProjectTile): string {
  if (tile.upgrades.length === 0) {
    const note =
      tile.unfixedCount > 0
        ? "No patched version is listed yet."
        : "No package upgrade line is listed for this project.";
    return `<div class="tile-run"><p class="tile-run-label">Run this version</p><p class="tile-unfixed">${escapeHtml(note)}</p></div>`;
  }
  const rows = tile.upgrades
    .map((upgrade) => {
      const line = safeVersionLine(upgrade);
      const command = upgrade.command
        ? `<p class="copy-row"><code class="mono">${escapeHtml(upgrade.command)}</code>${copyButton(upgrade.command, `Copy upgrade command for ${upgrade.packageName}`)}</p>`
        : "";
      const unfixed =
        upgrade.unfixedCount > 0
          ? `<p class="tile-unfixed">${upgrade.unfixedCount} ${upgrade.unfixedCount === 1 ? "advisory has" : "advisories have"} no fix yet for ${escapeHtml(upgrade.packageName)}.</p>`
          : "";
      return `<li><p class="tile-version mono">${escapeHtml(line)}</p>${command}${unfixed}</li>`;
    })
    .join("");
  const extra =
    tile.unfixedCount > 0 && tile.upgrades.every((upgrade) => upgrade.unfixedCount === 0)
      ? `<p class="tile-unfixed">${tile.unfixedCount} ${tile.unfixedCount === 1 ? "advisory has" : "advisories have"} no fix yet.</p>`
      : "";
  return `<div class="tile-run"><p class="tile-run-label">Run this version</p><ul class="tile-upgrades">${rows}</ul>${extra}</div>`;
}

function renderImportant(tile: ProjectTile): string {
  if (tile.important.length === 0) return "";
  const items = tile.important
    .map((advisory) => {
      const fix = advisory.affected.some((row) => Boolean(row.fixedVersion)) ? "" : " · no fix yet";
      return `<li><a href="/advisories/${escapeHtml(advisory.id)}/"><span class="pill sev-${advisory.severity}">${escapeHtml(labelSeverity(advisory.severity))}</span> ${renderTitleHtml(advisory.title)}</a><span class="tile-adv-meta">${escapeHtml(formatDate(advisory.publishedAt))}${fix}</span></li>`;
    })
    .join("");
  return `<div class="tile-open"><p class="tile-run-label">Open advisories</p><ul>${items}</ul></div>`;
}

function copyButton(value: string, label: string): string {
  return `<button type="button" class="copy-button" data-copy="${escapeHtml(value)}" aria-label="${escapeHtml(label)}">${icon("copy", "icon icon-ice")}<span>Copy</span></button>`;
}
