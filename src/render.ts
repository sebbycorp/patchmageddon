import { createHash } from "node:crypto";
import { stripRepeatedAdvisorySections } from "./details.js";
import { canonicalEcosystem } from "./ecosystems.js";
import { escapeHtml, formatDate } from "./format.js";
import { categoryIcon, icon } from "./icons.js";
import { listedDataset } from "./listed.js";
import { oneLine } from "./normalize.js";
import { renderOverview, renderSeverityMeter, severityPhrase, tallySeverities } from "./overview.js";
import { advisoryOgPath, advisoryShareTitle, labelSeverity } from "./share.js";
import { renderStatusBoard } from "./board.js";
import { displayTitle, renderTitleHtml } from "./titles.js";
import type { Advisory, Dataset, Watchlist, WatchProject } from "./types.js";
import { minimumSafeUpgrades, normalizeRange, upgradeCommand } from "./versions.js";

export const SITE_ORIGIN = "https://patchmageddon.ai";
export const HOME_PAGE_SIZE = 40;

export const THEME_SCRIPT =
  '(function(){try{var q=new URLSearchParams(location.search).get("theme");var t=(q==="light"||q==="dark")?q:localStorage.getItem("theme");if(t!=="light"&&t!=="dark")t="dark";document.documentElement.setAttribute("data-theme",t);}catch(e){document.documentElement.setAttribute("data-theme","dark");}})();';

export function themeScriptHash(): string {
  return createHash("sha256").update(THEME_SCRIPT).digest("base64");
}

export function contentSecurityPolicy(): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'sha256-${themeScriptHash()}'`,
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

type Nav = "status" | "advisories" | "projects" | "about" | "";

type Page = {
  title: string;
  description: string;
  path: string;
  nav: Nav;
  body: string;
  ogType?: string;
  ogImage?: string;
  rssHref?: string;
  rssTitle?: string;
  rail?: string;
};

export function renderPage(page: Page, assets: { css: string; js: string }): string {
  const canonical = `${SITE_ORIGIN}${page.path}`;
  const csp = contentSecurityPolicy();
  const ogImage = `${SITE_ORIGIN}${page.ogImage ?? "/og.png"}`;
  const rssHref = page.rssHref ?? `${SITE_ORIGIN}/rss.xml`;
  const rssTitle = page.rssTitle ?? "patchmageddon";
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(page.title)}</title>
  <meta name="description" content="${escapeHtml(page.description)}">
  <link rel="canonical" href="${escapeHtml(canonical)}">
  <meta property="og:title" content="${escapeHtml(page.title)}">
  <meta property="og:description" content="${escapeHtml(page.description)}">
  <meta property="og:type" content="${page.ogType ?? "website"}">
  <meta property="og:url" content="${escapeHtml(canonical)}">
  <meta property="og:image" content="${escapeHtml(ogImage)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(page.title)}">
  <meta name="twitter:description" content="${escapeHtml(page.description)}">
  <meta name="twitter:image" content="${escapeHtml(ogImage)}">
  <meta http-equiv="Content-Security-Policy" content="${escapeHtml(csp)}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(rssTitle)}" href="${escapeHtml(rssHref)}">
  <link rel="alternate" type="application/atom+xml" title="patchmageddon" href="${SITE_ORIGIN}/atom.xml">
  <link rel="alternate" type="application/json" title="patchmageddon advisories" href="${SITE_ORIGIN}/advisories.json">
  <link rel="stylesheet" href="${escapeHtml(assets.css)}">
  <script>${THEME_SCRIPT}</script>
</head>
<body>
  <a class="skip" href="#content">Skip to content</a>
  ${header(page.nav)}
  <main id="content" class="wrap">
    ${page.body}
  </main>
  ${footer()}
  <script src="${escapeHtml(assets.js)}" defer></script>
</body>
</html>
`;
}

export function renderHome(dataset: Dataset, watchlist: Watchlist, assets: { css: string; js: string }): string {
  dataset = listedDataset(dataset);
  const description = "Patch status for the AI agent stack: MCP, agent frameworks, gateways, model servers, Kubernetes, and Envoy.";
  return renderPage(
    {
      title: "Patch status · patchmageddon",
      description,
      path: "/",
      nav: "status",
      body: renderStatusBoard(dataset, watchlist),
    },
    assets,
  );
}

export function renderAdvisories(dataset: Dataset, watchlist: Watchlist, assets: { css: string; js: string }): string {
  dataset = listedDataset(dataset);
  const description = "Security advisories for the AI agent stack: MCP, agent frameworks, gateways, model servers, Kubernetes, and Envoy.";
  const visible = dataset.advisories.slice(0, HOME_PAGE_SIZE);
  const body = `
    <h1>Advisories</h1>
    <p class="lede">The full advisory feed for the last ${dataset.lookbackDays} days. The <a href="/">status board</a> shows what to run for each watched project.</p>
    <section class="feed-section" aria-labelledby="feed-heading" data-generated-at="${escapeHtml(dataset.generatedAt)}" data-page-size="${HOME_PAGE_SIZE}" data-feed-index="/feed-index.json">
      <h2 class="feed-heading" id="feed-heading">Latest advisories</h2>
      <noscript class="noscript">Search and filters need JavaScript. The list below is the newest ${Math.min(HOME_PAGE_SIZE, dataset.advisories.length)} advisories. The full feed is in <a href="/rss.xml">RSS</a> and <a href="/advisories.json">JSON</a>.</noscript>
      ${filters(watchlist, { action: "/advisories/" })}
      <p class="shown" data-shown>${dataset.advisories.length} advisories</p>
      <p class="empty" data-empty hidden>Nothing matches. Clear the active filters or the search box.</p>
      <ol class="feed" id="feed">
        ${visible.map((advisory) => renderCard(advisory, watchlist)).join("\n")}
      </ol>
      ${
        dataset.advisories.length > HOME_PAGE_SIZE
          ? `<p class="more-row"><button class="text-button" type="button" data-show-more>Show more</button></p>`
          : `<p class="more-row"><button class="text-button" type="button" data-show-more hidden>Show more</button></p>`
      }
    </section>
    ${renderOverview(dataset, watchlist)}
  `;
  return renderPage(
    { title: "Advisories · patchmageddon", description, path: "/advisories/", nav: "advisories", body },
    assets,
  );
}

export function renderAdvisory(
  advisory: Advisory,
  watchlist: Watchlist,
  assets: { css: string; js: string },
  options: { ogImage?: string } = {},
): string {
  const projects = projectsFor(advisory, watchlist);
  const title = displayTitle(advisory.title);
  const details = stripRepeatedAdvisorySections(advisory.details);
  const description = metaText(`${displayTitle(advisory.summary)} ${fixedLabel(advisory)}`);
  const affectedJson = escapeHtml(JSON.stringify(advisory.affected.map((row) => ({
    packageName: row.packageName,
    ecosystem: canonicalEcosystem(row.ecosystem),
    vulnerableRange: normalizeRange(row.vulnerableRange),
    fixedVersion: row.fixedVersion,
  }))));
  const commands = unique(
    advisory.affected
      .map((row) => {
        const version = row.fixedVersion;
        if (!version) return null;
        return upgradeCommand(canonicalEcosystem(row.ecosystem), row.packageName, version);
      })
      .filter((value): value is string => Boolean(value)),
  );
  const body = `
    <p class="crumb"><a href="/advisories/">Advisories</a> / ${escapeHtml(advisory.id)}</p>
    <div class="item-top">
      <span class="pill sev-${advisory.severity}">${escapeHtml(labelSeverity(advisory.severity))}${advisory.withdrawnAt ? `<span class="withdrawn">Withdrawn</span>` : ""}</span>
      <time class="when" datetime="${escapeHtml(advisory.publishedAt)}">${escapeHtml(formatDate(advisory.publishedAt))}</time>
    </div>
    <h1>${renderTitleHtml(advisory.title)}</h1>
    <p class="ids">
      ${advisory.ghsaId ? `<span class="id-chip"><a class="mono" href="${escapeHtml(githubAdvisoryUrl(advisory.ghsaId))}">${escapeHtml(advisory.ghsaId)}</a>${copyButton(advisory.ghsaId, "Copy GHSA id")}</span>` : ""}
      ${advisory.cveId ? `<span class="id-chip"><a class="mono" href="https://nvd.nist.gov/vuln/detail/${escapeHtml(advisory.cveId)}">${escapeHtml(advisory.cveId)}</a>${copyButton(advisory.cveId, "Copy CVE id")}</span>` : ""}
      ${advisory.cvssScore !== null ? `<span class="mono">CVSS ${advisory.cvssScore.toFixed(1)}</span>` : ""}
    </p>
    <section class="section callout">
      <h2>What to do</h2>
      <div class="prose">${renderWhatToDo(advisory.whatToDo)}</div>
      ${commands.map((command) => `<p class="copy-row"><code class="mono">${escapeHtml(command)}</code>${copyButton(command, "Copy upgrade command")}</p>`).join("")}
    </section>
    <section class="section callout check-panel" data-affected-check>
      <h2>Am I affected?</h2>
      <p class="lede">Type the version you run. The check uses the ranges on this page.</p>
      <label class="field"><span>Your version</span><input type="text" data-version-input placeholder="0.36.0" autocomplete="off" spellcheck="false"></label>
      <p class="check-result" data-version-result hidden></p>
      <div hidden data-affected-data>${affectedJson}</div>
    </section>
    <section class="section">
      <h2>Affected</h2>
      <div class="table-wrap">
        <table class="affected-table">
          <thead>
            <tr><th>Package</th><th>Affected versions</th><th>Fixed in</th><th>Project</th></tr>
          </thead>
          <tbody>
            ${advisory.affected
              .map((row) => {
                const project = watchlist.projects.find((item) => item.id === row.projectId);
                const projectCell = project
                  ? `<a href="/projects/${escapeHtml(project.id)}/">${escapeHtml(project.name)}</a>`
                  : escapeHtml(row.projectId);
                const rangeText = normalizeRange(row.vulnerableRange);
                const fixed = row.fixedVersion
                  ? `<span class="mono">${escapeHtml(row.fixedVersion)}</span>`
                  : `<span class="muted">Not listed</span>`;
                const range = rangeText
                  ? escapeHtml(rangeText)
                  : `<span class="muted">Not listed</span>`;
                return `<tr><td data-label="Package">${escapeHtml(row.packageName)} <span class="mono">${escapeHtml(canonicalEcosystem(row.ecosystem))}</span></td><td data-label="Affected versions">${range}</td><td data-label="Fixed in">${fixed}</td><td data-label="Project">${projectCell}</td></tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </section>
    ${
      details
        ? `<section class="section">
      <h2>What it means</h2>
      <div class="md">${renderMarkdown(details)}</div>
    </section>`
        : ""
    }
    <section class="section">
      <h2>References</h2>
      <ul class="refs">
        ${referenceLinks(advisory).map((url) => `<li><a href="${escapeHtml(url)}">${escapeHtml(linkLabel(url))}</a></li>`).join("")}
      </ul>
    </section>
    <p class="status">Projects: ${projects.map((project) => `<a href="/projects/${escapeHtml(project.id)}/">${escapeHtml(project.name)}</a>`).join(", ")}. Sources: ${escapeHtml(advisory.sources.join(", "))}.</p>
  `;
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    datePublished: advisory.publishedAt,
    dateModified: advisory.updatedAt,
    description: displayTitle(advisory.summary),
    url: `${SITE_ORIGIN}/advisories/${advisory.id}/`,
  });
  const html = renderPage(
    {
      title: advisoryShareTitle(advisory, watchlist),
      description,
      path: `/advisories/${advisory.id}/`,
      nav: "advisories",
      ogType: "article",
      ogImage: options.ogImage ?? advisoryOgPath(advisory, false),
      body,
    },
    assets,
  );
  return html.replace("</head>", `  <script type="application/ld+json">${jsonLd.replaceAll("<", "\\u003c")}</script>\n</head>`);
}

export function renderProject(project: WatchProject, dataset: Dataset, watchlist: Watchlist, assets: { css: string; js: string }): string {
  dataset = listedDataset(dataset);
  const advisories = dataset.advisories.filter((advisory) => advisory.projectIds.includes(project.id));
  const category = watchlist.categories.find((item) => item.id === project.category);
  const packages = project.packages.map((pkg) => `${pkg.name} (${canonicalEcosystem(pkg.ecosystem)})`).join(", ");
  const counts = tallySeverities(advisories);
  const phrase = severityPhrase(counts);
  const rssPath = `/projects/${project.id}/rss.xml`;
  const upgrades = minimumSafeUpgrades(advisories, project.id);
  const affectedJson = escapeHtml(
    JSON.stringify(
      advisories.flatMap((advisory) =>
        advisory.affected
          .filter((row) => row.projectId === project.id)
          .map((row) => ({
            advisoryId: advisory.id,
            packageName: row.packageName,
            ecosystem: canonicalEcosystem(row.ecosystem),
            vulnerableRange: normalizeRange(row.vulnerableRange),
            fixedVersion: row.fixedVersion,
          })),
      ),
    ),
  );
  const body = `
    <p class="crumb"><a href="/projects/">Projects</a> / ${escapeHtml(project.name)}</p>
    <h1>${escapeHtml(project.name)}</h1>
    <p class="lede">${escapeHtml(project.summary)}</p>
    ${phrase ? `<p class="mix">${renderSeverityMeter(counts)}<span>${escapeHtml(phrase)}</span></p>` : ""}
    <p class="status">${category ? escapeHtml(category.name) : ""}. <a href="${escapeHtml(project.homepage)}">Project site</a>${project.repo ? `. <a href="https://github.com/${escapeHtml(project.repo)}">${escapeHtml(project.repo)}</a>` : ""}. ${advisories.length} ${advisories.length === 1 ? "advisory" : "advisories"} since ${escapeHtml(formatDate(dataset.windowStart))}. <a href="${escapeHtml(rssPath)}">RSS</a>.</p>
    ${packages ? `<p class="status">Watched packages: ${escapeHtml(packages)}.</p>` : ""}
    ${
      upgrades.length > 0
        ? `<section class="section callout">
      <h2>Upgrade to fix listed advisories</h2>
      <ul class="upgrade-list">
        ${upgrades
          .map((upgrade) => {
            const command = upgrade.command
              ? `<p class="copy-row"><code class="mono">${escapeHtml(upgrade.command)}</code>${copyButton(upgrade.command, "Copy upgrade command")}</p>`
              : "";
            return `<li><p>${escapeHtml(upgrade.phrase)}</p>${command}</li>`;
          })
          .join("")}
      </ul>
    </section>`
        : ""
    }
    ${
      advisories.length > 0
        ? `<section class="section callout check-panel" data-affected-check>
      <h2>Am I affected?</h2>
      <p class="lede">Type the version you run. The check uses the ranges listed for this project.</p>
      <label class="field"><span>Your version</span><input type="text" data-version-input placeholder="0.36.0" autocomplete="off" spellcheck="false"></label>
      <p class="check-result" data-version-result hidden></p>
      <div hidden data-affected-data>${affectedJson}</div>
    </section>`
        : ""
    }
    ${
      advisories.length === 0
        ? `<p class="empty">${escapeHtml(project.name)} has no advisories published in the last ${dataset.lookbackDays} days.</p>`
        : `<section class="feed-section" data-generated-at="${escapeHtml(dataset.generatedAt)}" data-project-lock="${escapeHtml(project.id)}">
      <noscript class="noscript">Search and filters need JavaScript. The list below is every advisory for this project.</noscript>
      ${filters(watchlist, { action: `/projects/${project.id}/`, compact: true })}
      <p class="shown" data-shown>${advisories.length} ${advisories.length === 1 ? "advisory" : "advisories"}</p>
      <p class="empty" data-empty hidden>Nothing matches. Clear the active filters or the search box.</p>
      <ol class="feed" id="feed">${advisories.map((advisory) => renderCard(advisory, watchlist, { hideProject: project.id })).join("")}</ol>
    </section>`
    }
  `;
  return renderPage(
    {
      title: `${project.name} advisories · patchmageddon`,
      description: metaText(`${project.summary} Advisories from the last ${dataset.lookbackDays} days.`),
      path: `/projects/${project.id}/`,
      nav: "projects",
      rssHref: `${SITE_ORIGIN}${rssPath}`,
      rssTitle: `${project.name} advisories`,
      body,
    },
    assets,
  );
}

export function renderProjects(dataset: Dataset, watchlist: Watchlist, assets: { css: string; js: string }): string {
  dataset = listedDataset(dataset);
  const groups = watchlist.categories
    .map((category) => {
      const projects = watchlist.projects.filter((project) => project.category === category.id);
      const rows = projects
        .map((project) => {
          const matched = dataset.advisories.filter((advisory) => advisory.projectIds.includes(project.id));
          const count = matched.length;
          const meter = renderSeverityMeter(tallySeverities(matched));
          return `<li><a class="row" href="/projects/${escapeHtml(project.id)}/"><span class="row-main"><strong>${escapeHtml(project.name)}</strong><span class="row-summary">${escapeHtml(project.summary)}</span></span><span class="row-aside">${meter}<span class="count">${count} ${count === 1 ? "advisory" : "advisories"}</span></span></a></li>`;
        })
        .join("");
      return `<section class="group"><h2>${categoryIcon(category.id)} ${escapeHtml(category.name)}</h2><p class="lede">${escapeHtml(category.description)}</p><ul class="project-list">${rows}</ul></section>`;
    })
    .join("");
  return renderPage(
    {
      title: "Projects · patchmageddon",
      description: "Projects watched for security advisories across MCP, agent frameworks, gateways, model servers, and Kubernetes.",
      path: "/projects/",
      nav: "projects",
      body: `<h1>Projects</h1><p class="lede">These are the MCP servers, agent frameworks, gateways, model servers, and cluster tools this site watches. Counts are advisories from the last ${dataset.lookbackDays} days.</p>${groups}`,
    },
    assets,
  );
}

export function renderAbout(dataset: Dataset, assets: { css: string; js: string }): string {
  const body = `
    <h1>About</h1>
    <div class="prose">
      <section class="section">
        <h2>What this covers</h2>
        <p>Patchmageddon lists security advisories for a watchlist of MCP SDKs and servers, agent frameworks, LLM gateways, model servers, and Kubernetes and Envoy. The list lives in watchlist.json.</p>
      </section>
      <section class="section">
        <h2>Where the records come from</h2>
        <p>A GitHub Action runs once a day. It reads the GitHub Advisory Database and OSV.dev for every package and repository on the watchlist, keeps advisories published in the last ${dataset.lookbackDays} days, and merges records that share a CVE or GHSA id.</p>
        <p>The title on each advisory is the vendor's summary. What it means is the rest of the advisory text, when the source included more. What to do is the fixed version, written as an upgrade line. When GitHub and OSV both have a severity, the page uses the GitHub severity. NVD scoring stays off unless the refresh job has an NVD API key.</p>
      </section>
      <section class="section">
        <h2>How to add a project</h2>
        <p>Add an entry to watchlist.json with a category, the packages to query, and the GitHub repo if it publishes its own advisories. The next refresh picks it up.</p>
      </section>
      <section class="section">
        <h2>Feeds</h2>
        <p>The home page is a status board for every watched project. The full advisory list is on <a href="/advisories/">Advisories</a>, newest first. <a href="/rss.xml">RSS</a> and <a href="/atom.xml">Atom</a> list the same advisories. <a href="/advisories.json">advisories.json</a> is the JSON file for a newsletter or an X account. Each object has id, url, title, summary, severity, publishedAt, whatToDo, affected packages, projects, and references.</p>
        <p>Check the linked advisory before you upgrade. This site repeats public advisory data and can lag the vendor by a day.</p>
      </section>
    </div>
  `;
  return renderPage(
    {
      title: "About · patchmageddon",
      description: "How Patchmageddon collects advisories and how to add a project to the watchlist.",
      path: "/about/",
      nav: "about",
      body,
    },
    assets,
  );
}

export function renderNotFound(assets: { css: string; js: string }): string {
  return renderPage(
    {
      title: "Page not found · patchmageddon",
      description: "That page is not on patchmageddon.",
      path: "/404.html",
      nav: "",
      body: `<h1>Page not found</h1><p class="lede">That page is not on this site. Patch status is on the <a href="/">home page</a>. The advisory feed is on <a href="/advisories/">Advisories</a>.</p>`,
    },
    assets,
  );
}

export function renderRss(dataset: Dataset, options: { title?: string; link?: string; description?: string } = {}): string {
  dataset = listedDataset(dataset);
  const items = dataset.advisories
    .map((advisory) => {
      const link = `${SITE_ORIGIN}/advisories/${encodeURIComponent(advisory.id)}/`;
      return `    <item>
      <title>${escapeXml(displayTitle(advisory.title))}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(new Date(advisory.publishedAt).toUTCString())}</pubDate>
      <category>${escapeXml(advisory.severity)}</category>
      <description>${escapeXml(`${displayTitle(advisory.summary)}\n\n${advisory.whatToDo}`)}</description>
    </item>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(options.title ?? "patchmageddon")}</title>
    <link>${escapeXml(options.link ?? `${SITE_ORIGIN}/`)}</link>
    <description>${escapeXml(options.description ?? "Security advisories for the AI agent stack.")}</description>
    <lastBuildDate>${escapeXml(new Date(dataset.generatedAt).toUTCString())}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

export function renderAtom(dataset: Dataset): string {
  dataset = listedDataset(dataset);
  const items = dataset.advisories
    .map((advisory) => {
      const link = `${SITE_ORIGIN}/advisories/${encodeURIComponent(advisory.id)}/`;
      return `  <entry>
    <title>${escapeXml(displayTitle(advisory.title))}</title>
    <id>${escapeXml(link)}</id>
    <link href="${escapeXml(link)}"/>
    <updated>${escapeXml(advisory.updatedAt)}</updated>
    <published>${escapeXml(advisory.publishedAt)}</published>
    <summary>${escapeXml(`${displayTitle(advisory.summary)}\n\n${advisory.whatToDo}`)}</summary>
  </entry>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>patchmageddon</title>
  <link href="${SITE_ORIGIN}/atom.xml" rel="self"/>
  <link href="${SITE_ORIGIN}/"/>
  <id>${SITE_ORIGIN}/</id>
  <updated>${escapeXml(dataset.generatedAt)}</updated>
${items}
</feed>
`;
}

export function renderPublicJson(dataset: Dataset, watchlist: Watchlist): string {
  dataset = listedDataset(dataset);
  const payload = {
    generatedAt: dataset.generatedAt,
    lookbackDays: dataset.lookbackDays,
    windowStart: dataset.windowStart,
    count: dataset.advisories.length,
    advisories: dataset.advisories.map((advisory) => ({
      id: advisory.id,
      url: `${SITE_ORIGIN}/advisories/${advisory.id}/`,
      title: displayTitle(advisory.title),
      summary: displayTitle(advisory.summary),
      severity: advisory.severity,
      cvssScore: advisory.cvssScore,
      publishedAt: advisory.publishedAt,
      updatedAt: advisory.updatedAt,
      withdrawnAt: advisory.withdrawnAt,
      whatToDo: advisory.whatToDo,
      cveId: advisory.cveId,
      ghsaId: advisory.ghsaId,
      aliases: advisory.aliases,
      projects: projectsFor(advisory, watchlist).map((project) => ({
        id: project.id,
        name: project.name,
        category: project.category,
      })),
      affected: advisory.affected,
      references: advisory.references,
      sources: advisory.sources,
    })),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function renderFeedIndex(dataset: Dataset, watchlist: Watchlist): string {
  dataset = listedDataset(dataset);
  const payload = {
    generatedAt: dataset.generatedAt,
    pageSize: HOME_PAGE_SIZE,
    advisories: dataset.advisories.map((advisory) => {
      const projects = projectsFor(advisory, watchlist);
      const categories = unique(projects.map((project) => project.category));
      const search = [
        displayTitle(advisory.title),
        displayTitle(advisory.summary),
        advisory.id,
        advisory.cveId ?? "",
        advisory.ghsaId ?? "",
        ...advisory.aliases,
        ...advisory.affected.map((row) => `${row.packageName} ${row.fixedVersion ?? ""}`),
        ...projects.map((project) => project.name),
        advisory.whatToDo,
      ]
        .join(" ")
        .toLowerCase();
      return {
        id: advisory.id,
        title: displayTitle(advisory.title),
        titleHtml: renderTitleHtml(advisory.title),
        severity: advisory.severity,
        publishedAt: advisory.publishedAt,
        publishedLabel: formatDate(advisory.publishedAt),
        projectIds: advisory.projectIds,
        categories,
        search,
        patched: advisory.affected.some((row) => Boolean(row.fixedVersion)),
        fixedLabel: fixedLabel(advisory),
        cveOrId: advisory.cveId ?? advisory.id,
        projects: projects.map((project) => ({ id: project.id, name: project.name })),
      };
    }),
  };
  return `${JSON.stringify(payload)}\n`;
}

export function renderSitemap(paths: string[]): string {
  const body = paths
    .map((path) => `  <url><loc>${SITE_ORIGIN}${path === "/" ? "/" : path}</loc></url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`;
}

export function renderHeaders(): string {
  const csp = contentSecurityPolicy();
  return `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: ${csp}

/advisories.json
  Access-Control-Allow-Origin: *

/rss.xml
  Access-Control-Allow-Origin: *

/projects/*/rss.xml
  Access-Control-Allow-Origin: *

/feed-index.json
  Access-Control-Allow-Origin: *

/atom.xml
  Access-Control-Allow-Origin: *

/assets/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable

/fonts/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable

https://:subdomain.workers.dev/*
  X-Robots-Tag: noindex
`;
}

export function renderRedirects(): string {
  return `/api/advisories.json /advisories.json 301
/feed /rss.xml 301
/feed.xml /rss.xml 301
/atom /atom.xml 301
`;
}

function renderCard(advisory: Advisory, watchlist: Watchlist, options: { hideProject?: string } = {}): string {
  const projects = projectsFor(advisory, watchlist);
  const categories = unique(projects.map((project) => project.category));
  const title = displayTitle(advisory.title);
  const search = [
    title,
    displayTitle(advisory.summary),
    advisory.id,
    advisory.cveId ?? "",
    advisory.ghsaId ?? "",
    ...advisory.aliases,
    ...advisory.affected.map((row) => `${row.packageName} ${row.fixedVersion ?? ""}`),
    ...projects.map((project) => project.name),
    advisory.whatToDo,
  ]
    .join(" ")
    .toLowerCase();
  const patched = advisory.affected.some((row) => Boolean(row.fixedVersion)) ? "yes" : "no";
  return `<li class="item" data-advisory data-severity="${escapeHtml(advisory.severity)}" data-projects="${escapeHtml(advisory.projectIds.join(" "))}" data-categories="${escapeHtml(categories.join(" "))}" data-published="${escapeHtml(advisory.publishedAt)}" data-patched="${patched}" data-search="${escapeHtml(search)}">
    <div class="item-top">
      <a class="pill sev-${advisory.severity}" href="/advisories/${escapeHtml(advisory.id)}/">${escapeHtml(labelSeverity(advisory.severity))}</a>
      <time class="when" datetime="${escapeHtml(advisory.publishedAt)}">${escapeHtml(formatDate(advisory.publishedAt))}</time>
    </div>
    <h2><a href="/advisories/${escapeHtml(advisory.id)}/">${renderTitleHtml(advisory.title)}</a></h2>
    <p class="item-meta">
      ${projects
        .filter((project) => project.id !== options.hideProject)
        .map((project) => `<a href="/projects/${escapeHtml(project.id)}/">${escapeHtml(project.name)}</a>`)
        .join("")}
      <span>${escapeHtml(fixedLabel(advisory))}</span>
      <span class="mono">${escapeHtml(advisory.cveId ?? advisory.id)}</span>
    </p>
  </li>`;
}

function filters(watchlist: Watchlist, options: { action: string; compact?: boolean } = { action: "/advisories/" }): string {
  const severities = ["all", "critical", "high", "medium", "low", "unknown"] as const;
  const buttons = severities
    .map((severity) => {
      const label = severity === "all" ? "All" : labelSeverity(severity);
      const dot = severity === "all" ? "" : `<span class="dot sev-${severity}" aria-hidden="true"></span>`;
      return `<button type="button" data-severity-value="${severity}" aria-pressed="${severity === "all" ? "true" : "false"}">${dot}${label}</button>`;
    })
    .join("");
  const categories = [`<option value="all">All categories</option>`]
    .concat(watchlist.categories.map((category) => `<option value="${escapeHtml(category.id)}">${escapeHtml(category.name)}</option>`))
    .join("");
  const projects = [`<option value="all">All projects</option>`]
    .concat(
      watchlist.categories.map((category) => {
        const options = watchlist.projects
          .filter((project) => project.category === category.id)
          .map((project) => `<option value="${escapeHtml(project.id)}">${escapeHtml(project.name)}</option>`)
          .join("");
        return `<optgroup label="${escapeHtml(category.name)}">${options}</optgroup>`;
      }),
    )
    .join("");
  const homeFields = options.compact
    ? ""
    : `      <label class="field"><span>${icon("filter", "icon icon-ice")} Category</span><select name="category" data-category>${categories}</select></label>
      <label class="field"><span>${icon("layers", "icon icon-teal")} Project</span><select name="project" data-project>${projects}</select></label>`;
  const windowFields = `<div class="filter-row">
      <label class="field"><span>${icon("clock", "icon icon-peri")} Time window</span><select name="window" data-window>
        <option value="all">All</option>
        <option value="week">This week</option>
        <option value="30">30 days</option>
        <option value="90">90 days</option>
      </select></label>
      <label class="field"><span>${icon("patch", "icon icon-teal")} Patch status</span><select name="patch" data-patch>
        <option value="all">All</option>
        <option value="patched">Patched</option>
        <option value="unpatched">${options.compact ? "No patch yet" : "No fixed version yet"}</option>
      </select></label>
    </div>`;
  return `<form class="filters" data-filters action="${escapeHtml(options.action)}" method="get">
    <div class="filter-row${options.compact ? " filter-row-compact" : ""}">
      <label class="field"><span>${icon("search", "icon icon-cyan")} Search</span><input type="search" name="q" data-search placeholder="Title, CVE, package" autocomplete="off"></label>
      ${homeFields}
    </div>
    ${windowFields}
    <div>
      <div class="seg-label" id="severity-label">${icon("alert", "icon icon-amber")} Severity</div>
      <div class="seg" role="group" aria-labelledby="severity-label">${buttons}</div>
    </div>
    <div><button class="text-button" type="button" data-clear>Clear filters</button></div>
  </form>`;
}

function header(nav: Nav): string {
  const link = (href: string, id: Nav, label: string) =>
    `<a href="${href}"${nav === id ? ' aria-current="page"' : ""}>${label}</a>`;
  return `<header class="header">
    <div class="wrap header-inner">
      <a class="brand" href="/"><span class="mark" aria-hidden="true">${icon("mark", "icon icon-mark")}</span>patchmageddon</a>
      <nav class="nav" aria-label="Primary">
        ${link("/", "status", "Status")}
        ${link("/advisories/", "advisories", "Advisories")}
        ${link("/projects/", "projects", "Projects")}
        ${link("/about/", "about", "About")}
        <button type="button" class="icon-button" data-theme-toggle aria-label="Use light theme">
          ${icon("sun", "icon icon-sun")}
          ${icon("moon", "icon icon-moon")}
        </button>
      </nav>
    </div>
  </header>`;
}

function footer(): string {
  return `<footer class="footer"><div class="wrap">Data from the GitHub Advisory Database and OSV.dev. <a href="/about/">About</a>, <a href="/rss.xml">RSS</a>, <a href="/advisories.json">JSON</a>.</div></footer>`;
}

function renderMarkdown(source: string): string {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  let html = "";
  let inList = false;
  let fence: string[] | null = null;
  const closeList = () => {
    if (inList) {
      html += "</ul>";
      inList = false;
    }
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("```")) {
      if (fence) {
        html += `<pre><code>${escapeHtml(fence.join("\n"))}</code></pre>`;
        fence = null;
      } else {
        closeList();
        fence = [];
      }
      continue;
    }
    if (fence) {
      fence.push(line);
      continue;
    }
    if (!trimmed) {
      closeList();
      continue;
    }
    const heading = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (heading) {
      closeList();
      html += `<h3>${inlineMarkdown(heading[2] ?? "")}</h3>`;
      continue;
    }
    const item = /^[-*]\s+(.+)$/.exec(trimmed);
    if (item) {
      if (!inList) {
        html += "<ul>";
        inList = true;
      }
      html += `<li>${inlineMarkdown(item[1] ?? "")}</li>`;
      continue;
    }
    closeList();
    html += `<p>${inlineMarkdown(trimmed)}</p>`;
  }
  closeList();
  if (fence) html += `<pre><code>${escapeHtml(fence.join("\n"))}</code></pre>`;
  return html;
}

function inlineMarkdown(raw: string): string {
  const escaped = escapeHtml(raw);
  return escaped
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
}

function renderWhatToDo(text: string): string {
  const lines = text.split("\n").map((line) =>
    line.replace(/Affected versions: ([^.]+)\./g, (_, range: string) => `Affected versions: ${normalizeRange(range) ?? range}.`),
  );
  let html = "";
  let inList = false;
  for (const line of lines) {
    if (line.startsWith("- ")) {
      if (!inList) {
        html += "<ul>";
        inList = true;
      }
      html += `<li>${escapeHtml(line.slice(2))}</li>`;
    } else if (line.trim()) {
      if (inList) {
        html += "</ul>";
        inList = false;
      }
      html += `<p>${escapeHtml(line)}</p>`;
    }
  }
  if (inList) html += "</ul>";
  return html;
}

function projectsFor(advisory: Advisory, watchlist: Watchlist): WatchProject[] {
  return advisory.projectIds
    .map((id) => watchlist.projects.find((project) => project.id === id))
    .filter((project): project is WatchProject => Boolean(project));
}

function referenceLinks(advisory: Advisory): string[] {
  const urls = [...advisory.references];
  if (advisory.ghsaId) urls.push(githubAdvisoryUrl(advisory.ghsaId));
  if (advisory.cveId) urls.push(`https://nvd.nist.gov/vuln/detail/${advisory.cveId}`);
  return unique(urls);
}

function githubAdvisoryUrl(ghsa: string): string {
  return `https://github.com/advisories/${ghsa}`;
}

function fixedLabel(advisory: Advisory): string {
  const versions = unique(advisory.affected.map((row) => row.fixedVersion).filter((value): value is string => Boolean(value)));
  if (versions.length === 0) return "No fixed version listed";
  if (versions.length === 1) return `Fixed in ${versions[0]}`;
  if (versions.length === 2) return `Fixed in ${versions[0]} and ${versions[1]}`;
  return `Fixed in ${versions[0]} and ${versions.length - 1} other releases`;
}

function metaText(value: string): string {
  const text = oneLine(value);
  if (text.length <= 155) return text;
  const cut = text.slice(0, 155);
  const trimmed = cut.replace(/\s+\S*$/, "").trim();
  return trimmed || cut.trim();
}

function linkLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    const label = `${parsed.hostname}${path}`;
    return label.length > 72 ? `${label.slice(0, 69)}...` : label;
  } catch {
    return url;
  }
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function copyButton(value: string, label: string): string {
  return `<button type="button" class="copy-button" data-copy="${escapeHtml(value)}" aria-label="${escapeHtml(label)}">${icon("copy", "icon icon-ice")}<span>Copy</span></button>`;
}

function escapeXml(value: string): string {
  return escapeHtml(value);
}
