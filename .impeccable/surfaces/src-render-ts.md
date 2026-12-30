---
version: 1
slug: "src-render-ts"
primary_target: "src/render.ts"
related_targets: ["route:/about","route:/projects","route:/advisories"]
---

# Home status board

Mode: Operate

Audience: platform and security engineers scanning for patches.

Job: see, per watched project, whether they are clear or need to act, and which version to run.

## Direction contract

THESIS: A project status board for the agent stack. The first viewport is the summary and the first tiles. The full advisory feed lives on /advisories/.

OWN-WORLD: Midnight navy ground, hairline grid, ice-blue structure, emerald live dots, amber for critical and high. Plus Jakarta Sans for UI, JetBrains Mono for IDs and versions. Thin-stroke geometric icons.

STORY: The engineer sees which projects need action, copies the upgrade line, and opens a project or advisory.

FIRST VIEWPORT: Sticky header with Status, Advisories, Projects, About. Short header, summary, legend, light filters, then project tiles ordered by urgency.

FORM: seed: none (pinned). Project status board on the existing midnight console.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
