# Design

The site is a reading list. Dark is the default because the usual session is a laptop at night. Light is the same layout with the theme tokens swapped.

## Color

Neutrals carry the page. Severity pills are the only saturated color: critical, high, medium, low, and unknown. Tokens are custom properties in `src/site.css`. `[data-theme="light"]` replaces them. Focus, selection, and scrollbars use the same set.

## Type

Inter, self-hosted, weights 400 to 600. Sebastian asked for Inter or Geist. System monospace is used for CVE ids, versions, and code, not for labels.

## Layout

A 1080px column. Sticky header with the wordmark, Feed, Projects, About, and the theme button. The home page opens with the advisories heading, then figures for the current window, drawn from the dataset at build time: a ruled strip (advisories, critical, high, this week), weekly bars stacked by severity, then severity, projects, categories, ecosystems, and whether a patched version is listed. Severity color stays the only saturated color. Counts and bars are text as well as pictures.

The feed is rows with a bottom border and a hover wash. From 720px up, the severity and date sit to the left of the title. The advisory page leads with the upgrade, in a bordered panel, then the affected packages, then the longer advisory text. A project row shows a small severity meter when that project has advisories in the window.

## Motion

Hover and the theme change use a 160ms ease-out. `prefers-reduced-motion: reduce` removes those transitions.
