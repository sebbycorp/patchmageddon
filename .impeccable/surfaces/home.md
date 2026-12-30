---
version: 1
slug: "home"
primary_target: "home"
related_targets: ["route:/about","route:/projects","route:/advisories"]
---

# Home status board

Mode: Operate

Audience: platform and security engineers scanning for patches.

Job: see, per watched project, whether they are clear or need to act, and which version to run.

## Direction contract

THESIS: A project status board for the agent stack. One glance says clear or act, and the version to run. It refuses a giant advisory count, an orbital graph, and a triage rail.

OWN-WORLD: Midnight navy ground, hairline grid, ice text, Plus Jakarta Sans, JetBrains Mono, thin-stroke icons. Status pills carry the word and the color.

STORY: The engineer reads the summary, scans tiles by urgency, copies an upgrade command, and opens a project or advisory when they need the rest.

FIRST VIEWPORT: Sticky header with the mark, wordmark, Status, Advisories, Projects, About, and theme toggle. Then Patch status, last refreshed, the one-line summary, a short legend, search, and status and category chips. Tiles follow. Primary action is the project tile.

FORM: seed: none (pinned). "Project status board: one tile per watched project, urgency order, calm midnight console."

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
