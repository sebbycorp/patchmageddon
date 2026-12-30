import { escapeHtml, formatDate } from "./format.js";
import { icon } from "./icons.js";
import { canonicalEcosystem } from "./ecosystems.js";
import { listedDataset } from "./listed.js";
import { SEVERITIES, type Advisory, type Dataset, type Severity, type Watchlist } from "./types.js";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const PROJECT_CAP = 8;
const ECOSYSTEM_CAP = 12;

export type SeverityCounts = Record<Severity, number>;

export type WeekBucket = {
  start: string;
  counts: SeverityCounts;
  total: number;
};

export type NamedCount = {
  id: string;
  name: string;
  count: number;
};

export type Overview = {
  lookbackDays: number;
  generatedAt: string;
  total: number;
  severities: SeverityCounts;
  thisWeek: number;
  weeks: WeekBucket[];
  axisMax: number;
  projects: NamedCount[];
  restProjects: { projects: number; advisories: number };
  categories: NamedCount[];
  ecosystems: { name: string; count: number }[];
  ecosystemRest: { name: string; count: number }[];
  multiEcosystem: number;
  fixes: { yes: number; some: number; no: number };
};

export function emptySeverities(): SeverityCounts {
  return { critical: 0, high: 0, medium: 0, low: 0, unknown: 0 };
}

export function tallySeverities(advisories: Advisory[]): SeverityCounts {
  const counts = emptySeverities();
  for (const advisory of advisories) counts[advisory.severity] += 1;
  return counts;
}

export function severityPhrase(counts: SeverityCounts): string {
  return SEVERITIES.filter((severity) => counts[severity] > 0)
    .map((severity) => `${counts[severity]} ${severity}`)
    .join(", ");
}

export function renderSeverityMeter(counts: SeverityCounts): string {
  const total = SEVERITIES.reduce((sum, severity) => sum + counts[severity], 0);
  if (total === 0) return "";
  const active = SEVERITIES.filter((severity) => counts[severity] > 0);
  const shares = sharesAtLeastOne(active.map((severity) => counts[severity]));
  const segments = active
    .map((severity, index) => `<span class="meter-seg sev-${severity} grow-${shares[index] ?? 0}"></span>`)
    .join("");
  return `<span class="meter" aria-hidden="true">${segments}</span>`;
}

export function summarize(dataset: Dataset, watchlist: Watchlist): Overview {
  dataset = listedDataset(dataset);
  const generatedMs = Date.parse(dataset.generatedAt);
  const windowMs = Date.parse(dataset.windowStart);
  const thisWeekStart = Number.isFinite(generatedMs) ? generatedMs - WEEK_MS : Number.POSITIVE_INFINITY;
  const severities = emptySeverities();
  const fixes = { yes: 0, some: 0, no: 0 };
  const projectCounts = new Map<string, number>();
  const categoryCounts = new Map<string, number>();
  const ecosystemCounts = new Map<string, number>();
  let multiEcosystem = 0;
  let thisWeek = 0;

  const weekMap = new Map<string, WeekBucket>();
  if (Number.isFinite(windowMs) && Number.isFinite(generatedMs) && generatedMs >= windowMs) {
    for (let cursor = utcMonday(windowMs); cursor <= utcMonday(generatedMs); cursor += WEEK_MS) {
      const start = new Date(cursor).toISOString();
      weekMap.set(weekKey(cursor), { start, counts: emptySeverities(), total: 0 });
    }
  }

  for (const advisory of dataset.advisories) {
    severities[advisory.severity] += 1;
    const publishedMs = Date.parse(advisory.publishedAt);
    if (Number.isFinite(publishedMs) && publishedMs >= thisWeekStart) thisWeek += 1;
    fixes[fixState(advisory)] += 1;

    const ecosystems = new Set(advisory.affected.map((row) => canonicalEcosystem(row.ecosystem)).filter(Boolean));
    if (ecosystems.size > 1) multiEcosystem += 1;
    for (const ecosystem of ecosystems) ecosystemCounts.set(ecosystem, (ecosystemCounts.get(ecosystem) ?? 0) + 1);

    const categories = new Set<string>();
    for (const projectId of advisory.projectIds) {
      projectCounts.set(projectId, (projectCounts.get(projectId) ?? 0) + 1);
      const project = watchlist.projects.find((item) => item.id === projectId);
      if (project) categories.add(project.category);
    }
    for (const categoryId of categories) categoryCounts.set(categoryId, (categoryCounts.get(categoryId) ?? 0) + 1);

    if (Number.isFinite(publishedMs)) {
      const bucket = weekMap.get(weekKey(publishedMs));
      if (bucket) {
        bucket.counts[advisory.severity] += 1;
        bucket.total += 1;
      }
    }
  }

  const projects = [...projectCounts.entries()]
    .map(([id, count]) => ({
      id,
      name: watchlist.projects.find((project) => project.id === id)?.name ?? id,
      count,
    }))
    .filter((project) => project.count > 0)
    .sort(byCountThenName);
  const visibleProjects = projects.slice(0, PROJECT_CAP);
  const hiddenProjects = projects.slice(PROJECT_CAP);

  const categories = watchlist.categories.map((category) => ({
    id: category.id,
    name: category.name,
    count: categoryCounts.get(category.id) ?? 0,
  }));

  const ecosystems = [...ecosystemCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const visibleEcosystems = ecosystems.slice(0, ECOSYSTEM_CAP);
  const ecosystemRest = ecosystems.slice(ECOSYSTEM_CAP);

  const weeks = [...weekMap.values()];
  const peak = weeks.reduce((max, week) => Math.max(max, week.total), 0);

  return {
    lookbackDays: dataset.lookbackDays,
    generatedAt: dataset.generatedAt,
    total: dataset.advisories.length,
    severities,
    thisWeek,
    weeks,
    axisMax: axisMax(peak),
    projects: visibleProjects,
    restProjects: {
      projects: hiddenProjects.length,
      advisories: hiddenProjects.reduce((sum, project) => sum + project.count, 0),
    },
    categories,
    ecosystems: visibleEcosystems,
    ecosystemRest,
    multiEcosystem,
    fixes,
  };
}

export function renderOverview(dataset: Dataset, watchlist: Watchlist): string {
  dataset = listedDataset(dataset);
  const overview = summarize(dataset, watchlist);
  if (overview.total === 0) {
    return `<section class="overview" aria-labelledby="overview-heading">
      <h2 class="overview-heading" id="overview-heading">Last ${overview.lookbackDays} days</h2>
      <p class="empty">No advisories published in the last ${overview.lookbackDays} days.</p>
    </section>`;
  }

  const present = SEVERITIES.filter((severity) => overview.severities[severity] > 0);
  return `<section class="overview" aria-labelledby="overview-heading">
    <h2 class="overview-heading" id="overview-heading">Last ${overview.lookbackDays} days</h2>
    <div class="stats">
      <a class="stat" href="#feed"><span class="stat-ico">${icon("radar", "icon icon-cyan")}</span><span class="stat-n">${overview.total}</span><span class="stat-l">Advisories</span></a>
      <a class="stat" href="/advisories/?severity=critical#feed" data-feed-filter="severity" data-feed-value="critical"><span class="stat-ico">${icon("alert", "icon icon-amber")}</span><span class="stat-n sev-critical">${overview.severities.critical}</span><span class="stat-l">Critical</span></a>
      <a class="stat" href="/advisories/?severity=high#feed" data-feed-filter="severity" data-feed-value="high"><span class="stat-ico">${icon("alert", "icon icon-amber")}</span><span class="stat-n sev-high">${overview.severities.high}</span><span class="stat-l">High</span></a>
      <div class="stat"><span class="stat-ico">${icon("clock", "icon icon-ice")}</span><span class="stat-n">${overview.thisWeek}</span><span class="stat-l">This week</span></div>
    </div>
    <p class="overview-note">This week counts the 7 days before ${escapeHtml(formatDate(overview.generatedAt))}.</p>
    ${renderTimeChart(overview, present)}
    <div class="chart-grid">
      ${renderSeverityChart(overview, present)}
      ${renderProjectsChart(overview)}
      ${renderCategoriesChart(overview)}
      ${renderEcosystemsChart(overview)}
    </div>
    ${renderFixChart(overview)}
  </section>`;
}

function renderTimeChart(overview: Overview, present: Severity[]): string {
  const ticks = axisTicks(overview.axisMax);
  const mid = ticks.length === 3;
  const months = monthSpans(overview.weeks);
  const columns = overview.weeks
    .map((week) => {
      const active = present.filter((severity) => week.counts[severity] > 0);
      const shares = sharesAtLeastOne(active.map((severity) => week.counts[severity]));
      const segments = active
        .map((severity, index) => `<span class="seg sev-${severity} grow-${shares[index] ?? 0}"></span>`)
        .join("");
      const stackShare = week.total > 0 ? Math.max(1, Math.min(100, Math.round((week.total / overview.axisMax) * 100))) : 0;
      const spacer = stackShare < 100 ? `<div class="week-spacer grow-${100 - stackShare}"></div>` : "";
      const stack = stackShare > 0 ? `<div class="week-stack grow-${stackShare}">${segments}</div>` : "";
      return `<div class="week" title="${escapeHtml(weekTitle(week))}">${spacer}${stack}</div>`;
    })
    .join("");
  const monthLabels = months
    .map((month) => `<span class="grow-${month.weeks}">${escapeHtml(month.label)}</span>`)
    .join("");
  const yLabels = ticks.map((tick) => `<span>${tick}</span>`).join("");
  const legend = present
    .map((severity) => `<li><span class="dot sev-${severity}" aria-hidden="true"></span>${escapeHtml(labelSeverity(severity))}</li>`)
    .join("");
  const head = ["Week", ...present.map(labelSeverity), "Total"]
    .map((label, index) => `<th${index === 0 ? "" : ' class="num"'}>${escapeHtml(label)}</th>`)
    .join("");
  const rows = overview.weeks
    .map((week) => {
      const cells = present
        .map((severity) => `<td class="num">${week.counts[severity]}</td>`)
        .join("");
      return `<tr><th scope="row"><time datetime="${escapeHtml(week.start)}">${escapeHtml(formatDate(week.start))}</time></th>${cells}<td class="num">${week.total}</td></tr>`;
    })
    .join("");

  return `<figure class="chart chart-time">
    <figcaption>Published each week</figcaption>
    <div class="weeks${mid ? " has-mid" : ""}">
      <div class="weeks-y" aria-hidden="true">${yLabels}</div>
      <div class="weeks-plot" aria-hidden="true">${columns}</div>
      <div class="weeks-x" aria-hidden="true">${monthLabels}</div>
    </div>
    <ul class="legend legend-inline">${legend}</ul>
    <p class="chart-note">${escapeHtml(busiestSentence(overview.weeks))}</p>
    <details class="chart-data">
      <summary>Weekly counts</summary>
      <div class="table-wrap">
        <table>
          <caption class="sr-only">Advisories published each week, by severity</caption>
          <thead><tr>${head}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </details>
  </figure>`;
}

function renderSeverityChart(overview: Overview, present: Severity[]): string {
  const shares = sharePercents(present.map((severity) => overview.severities[severity]));
  const legend = present
    .map((severity, index) => {
      const count = overview.severities[severity];
      return `<a class="legend-row" href="/advisories/?severity=${severity}#feed" data-feed-filter="severity" data-feed-value="${severity}"><span class="dot sev-${severity}" aria-hidden="true"></span><span class="legend-name">${escapeHtml(labelSeverity(severity))}</span><span class="legend-n">${count}</span><span class="legend-pct">${shares[index]}%</span></a>`;
    })
    .join("");
  return `<figure class="chart">
    <figcaption>Severity</figcaption>
    <div class="severity-layout">
      ${renderDonut(overview, present)}
      <div class="legend">${legend}</div>
    </div>
  </figure>`;
}

function renderDonut(overview: Overview, present: Severity[]): string {
  const cx = 66;
  const cy = 66;
  const radius = 46;
  const width = 16;
  const circ = 2 * Math.PI * radius;
  const gap = present.length > 1 ? 2 : 0;
  let cursor = 0;
  const slices =
    present.length === 1
      ? `<circle class="seg sev-${present[0] ?? "unknown"}" cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke-width="${width}"><title>${escapeHtml(labelSeverity(present[0] ?? "unknown"))}: ${overview.total}</title></circle>`
      : present
          .map((severity) => {
            const count = overview.severities[severity];
            const slice = (count / overview.total) * circ;
            const draw = Math.max(0, slice - gap);
            const offset = -cursor;
            cursor += slice;
            return `<circle class="seg sev-${severity}" cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke-width="${width}" stroke-dasharray="${draw.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${escapeHtml(labelSeverity(severity))}: ${count}</title></circle>`;
          })
          .join("");
  return `<div class="donut">
    <svg viewBox="0 0 132 132" width="132" height="132" aria-hidden="true">
      <circle class="donut-track" cx="${cx}" cy="${cy}" r="${radius}" stroke-width="${width}" fill="none"></circle>
      ${slices}
    </svg>
    <div class="donut-center" aria-hidden="true"><strong>${overview.total}</strong><span>total</span></div>
  </div>`;
}

function renderProjectsChart(overview: Overview): string {
  const max = overview.projects.reduce((peak, project) => Math.max(peak, project.count), 0);
  const rows = overview.projects
    .map(
      (project) => `<li><a class="hbar" href="/projects/${escapeHtml(project.id)}/"><span class="hbar-name">${escapeHtml(project.name)}</span><span class="hbar-track" aria-hidden="true"><span class="hbar-fill ${widthClass(project.count, max)}"></span></span><span class="hbar-n">${project.count}</span></a></li>`,
    )
    .join("");
  const rest =
    overview.restProjects.projects > 0
      ? `<p class="chart-note">${escapeHtml(restSentence(overview.restProjects.projects, overview.restProjects.advisories))}</p>`
      : "";
  return `<figure class="chart">
    <figcaption>Projects</figcaption>
    <ol class="hbars">${rows}</ol>
    ${rest}
  </figure>`;
}

function renderCategoriesChart(overview: Overview): string {
  const max = overview.categories.reduce((peak, category) => Math.max(peak, category.count), 0);
  const rows = overview.categories
    .map(
      (category) => `<li><a class="hbar" href="/advisories/?category=${escapeHtml(category.id)}#feed" data-feed-filter="category" data-feed-value="${escapeHtml(category.id)}"><span class="hbar-name">${escapeHtml(category.name)}</span><span class="hbar-track" aria-hidden="true"><span class="hbar-fill ${widthClass(category.count, max)}"></span></span><span class="hbar-n">${category.count}</span></a></li>`,
    )
    .join("");
  return `<figure class="chart">
    <figcaption>Categories</figcaption>
    <ol class="hbars">${rows}</ol>
  </figure>`;
}

function renderEcosystemsChart(overview: Overview): string {
  const max = overview.ecosystems.reduce((peak, ecosystem) => Math.max(peak, ecosystem.count), 0);
  const rows = overview.ecosystems
    .map(
      (ecosystem) => `<li><div class="hbar"><span class="hbar-name">${escapeHtml(ecosystem.name)}</span><span class="hbar-track" aria-hidden="true"><span class="hbar-fill ${widthClass(ecosystem.count, max)}"></span></span><span class="hbar-n">${ecosystem.count}</span></div></li>`,
    )
    .join("");
  const notes: string[] = [];
  if (overview.multiEcosystem === 1) notes.push("1 advisory names packages in more than one ecosystem.");
  if (overview.multiEcosystem > 1) notes.push(`${overview.multiEcosystem} advisories name packages in more than one ecosystem.`);
  if (overview.ecosystemRest.length > 0) {
    const rest = overview.ecosystemRest.map((item) => `${item.name} (${item.count})`).join(", ");
    notes.push(`Also ${rest}.`);
  }
  const note = notes.length > 0 ? `<p class="chart-note">${escapeHtml(notes.join(" "))}</p>` : "";
  return `<figure class="chart">
    <figcaption>Ecosystems</figcaption>
    <ol class="hbars">${rows}</ol>
    ${note}
  </figure>`;
}

function renderFixChart(overview: Overview): string {
  const parts: { key: "yes" | "some" | "no"; count: number; text: string }[] = [
    {
      key: "yes",
      count: overview.fixes.yes,
      text: fixSentence(overview.fixes.yes, "every"),
    },
    {
      key: "some",
      count: overview.fixes.some,
      text: fixSentence(overview.fixes.some, "some"),
    },
    {
      key: "no",
      count: overview.fixes.no,
      text: fixSentence(overview.fixes.no, "none"),
    },
  ];
  const visibleParts = parts.filter((part) => part.count > 0);
  const fixShares = sharesAtLeastOne(visibleParts.map((part) => part.count));
  const bar = visibleParts
    .map((part, index) => `<span class="split-seg fix-${part.key} grow-${fixShares[index] ?? 0}"></span>`)
    .join("");
  const list = parts
    .filter((part) => part.count > 0)
    .map((part) => `<li><span class="swatch fix-${part.key}" aria-hidden="true"></span><span>${escapeHtml(part.text)}</span></li>`)
    .join("");
  return `<figure class="chart chart-fix">
    <figcaption>Patched versions</figcaption>
    <div class="split" aria-hidden="true">${bar}</div>
    <ul class="fix-list">${list}</ul>
  </figure>`;
}

function fixSentence(count: number, kind: "every" | "some" | "none"): string {
  const verb = count === 1 ? "advisory includes" : "advisories include";
  if (kind === "every") return `${count} ${verb} a patched version for every affected package.`;
  if (kind === "some") return `${count} ${verb} a patched version for some of their packages.`;
  return `${count} ${verb} no patched version.`;
}

function restSentence(projects: number, advisories: number): string {
  const project = projects === 1 ? "The other project has" : `The other ${projects} projects have`;
  const advisory = advisories === 1 ? "1 advisory" : `${advisories} advisories`;
  return `${project} ${advisory} in total.`;
}

function busiestSentence(weeks: WeekBucket[]): string {
  const peak = weeks.reduce((max, week) => Math.max(max, week.total), 0);
  if (peak === 0) return "No advisories were published in this window.";
  const peaks = weeks.filter((week) => week.total === peak);
  const noun = peak === 1 ? "1 advisory" : `${peak} advisories`;
  if (peaks.length === 1) return `The busiest week starts ${formatDate(peaks[0]?.start ?? "")}, with ${noun}.`;
  return `${peaks.length} weeks each have ${noun}, the most in this window.`;
}

function weekTitle(week: WeekBucket): string {
  const parts = SEVERITIES.filter((severity) => week.counts[severity] > 0).map(
    (severity) => `${week.counts[severity]} ${severity}`,
  );
  if (week.total === 0) return `Week of ${formatDate(week.start)}: 0`;
  return `Week of ${formatDate(week.start)}: ${week.total} total${parts.length ? `, ${parts.join(", ")}` : ""}`;
}

function monthSpans(weeks: WeekBucket[]): { label: string; weeks: number }[] {
  const spans: { label: string; weeks: number }[] = [];
  for (const week of weeks) {
    const label = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(week.start));
    const last = spans[spans.length - 1];
    if (last && last.label === label) last.weeks += 1;
    else spans.push({ label, weeks: 1 });
  }
  return spans;
}

function sharesAtLeastOne(counts: number[]): number[] {
  if (counts.length === 0) return [];
  const shares = sharePercents(counts);
  for (let index = 0; index < counts.length; index += 1) {
    if ((counts[index] ?? 0) > 0 && (shares[index] ?? 0) === 0) {
      let donor = 0;
      for (let cursor = 1; cursor < shares.length; cursor += 1) {
        if ((shares[cursor] ?? 0) > (shares[donor] ?? 0)) donor = cursor;
      }
      if (donor !== index && (shares[donor] ?? 0) > 1) {
        shares[donor] = (shares[donor] ?? 0) - 1;
        shares[index] = 1;
      }
    }
  }
  return shares;
}

function widthClass(count: number, max: number): string {
  if (max <= 0 || count <= 0) return "pct-0";
  const value = Math.max(1, Math.min(100, Math.round((count / max) * 100)));
  return `pct-${value}`;
}

function sharePercents(counts: number[]): number[] {
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (total <= 0) return counts.map(() => 0);
  const raw = counts.map((count) => (count / total) * 100);
  const floors = raw.map((value) => Math.floor(value));
  let left = 100 - floors.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({ index, frac: value - (floors[index] ?? 0) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);
  for (const item of order) {
    if (left <= 0) break;
    floors[item.index] = (floors[item.index] ?? 0) + 1;
    left -= 1;
  }
  return floors;
}

function axisMax(peak: number): number {
  if (peak <= 1) return 1;
  if (peak <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(peak));
  const steps = [1, 2, 2.5, 4, 5, 6, 8, 10];
  const frac = peak / pow;
  const step = steps.find((value) => value >= frac) ?? 10;
  return step * pow;
}

function axisTicks(max: number): number[] {
  if (max <= 1) return [max, 0];
  const mid = max / 2;
  if (Number.isInteger(mid)) return [max, mid, 0];
  return [max, 0];
}

function fixState(advisory: Advisory): "yes" | "some" | "no" {
  const flags = advisory.affected.map((row) => Boolean(row.fixedVersion));
  if (flags.length === 0 || flags.every((flag) => !flag)) return "no";
  if (flags.every(Boolean)) return "yes";
  return "some";
}

function utcMonday(ms: number): number {
  const date = new Date(ms);
  const day = date.getUTCDay();
  const delta = (day + 6) % 7;
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - delta);
}

function weekKey(ms: number): string {
  return new Date(utcMonday(ms)).toISOString().slice(0, 10);
}

function labelSeverity(severity: string): string {
  if (severity === "unknown") return "Unknown";
  return severity.slice(0, 1).toUpperCase() + severity.slice(1);
}

function byCountThenName(a: NamedCount, b: NamedCount): number {
  return b.count - a.count || a.name.localeCompare(b.name);
}
