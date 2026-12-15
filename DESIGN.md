# Design

The site is a reading list. Dark is the default because the usual session is a laptop at night. Light is the same layout with the theme tokens swapped.

## Color

Neutrals carry the page. Severity pills are the only saturated color: critical, high, medium, low, and unknown. Tokens are custom properties in `src/site.css`. `[data-theme="light"]` replaces them. Focus, selection, and scrollbars use the same set.

## Type

Inter, self-hosted, weights 400 to 600. Sebastian asked for Inter or Geist. System monospace is used for CVE ids, versions, and code, not for labels.

## Layout

An 880px column. Sticky header with the wordmark, Feed, Projects, About, and the theme button. The feed is rows with a bottom border and a hover wash. The advisory page leads with the upgrade, then the affected packages, then the longer advisory text.

## Motion

Hover and the theme change use a 160ms ease-out. `prefers-reduced-motion: reduce` removes those transitions.
