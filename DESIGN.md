---
name: patchmageddon
description: Night-shift triage console for AI agent stack advisories.
colors:
  bg: "#050914"
  bg-raised: "#0b1424"
  bg-rail: "#08111d"
  text: "#e7f3ff"
  text-secondary: "#a9c0d6"
  text-tertiary: "#8aa3bb"
  border: "rgba(125, 211, 252, 0.14)"
  border-strong: "rgba(125, 211, 252, 0.28)"
  hover: "rgba(94, 231, 255, 0.07)"
  focus: "#7dd3fc"
  selection: "rgba(94, 231, 255, 0.28)"
  scrollbar: "#2a4660"
  cyan: "#5ee7ff"
  ice: "#9ad8ff"
  teal: "#5eead4"
  peri: "#a5b4fc"
  amber: "#f5c16c"
  emerald: "#34d399"
  grid: "rgba(94, 231, 255, 0.045)"
  critical-fg: "#ffb4ab"
  critical-bg: "#3d1718"
  high-fg: "#f5c16c"
  high-bg: "#3a2a12"
  medium-fg: "#f8e29a"
  medium-bg: "#332c12"
  low-fg: "#9af0c4"
  low-bg: "#123028"
  unknown-fg: "#c9d7e6"
  unknown-bg: "#1b2838"
  bg-light: "#eef5fb"
  bg-raised-light: "#f7fbff"
  bg-rail-light: "#e7f0f8"
  text-light: "#102033"
  text-secondary-light: "#35506a"
  text-tertiary-light: "#4d6780"
  border-light: "rgba(14, 74, 110, 0.14)"
  border-strong-light: "rgba(14, 74, 110, 0.26)"
  hover-light: "rgba(8, 145, 178, 0.08)"
  focus-light: "#0369a1"
  selection-light: "rgba(3, 105, 161, 0.18)"
  scrollbar-light: "#9bb0c3"
  cyan-light: "#0e7490"
  ice-light: "#0369a1"
  teal-light: "#0f766e"
  peri-light: "#4338ca"
  amber-light: "#b45309"
  emerald-light: "#047857"
  grid-light: "rgba(14, 116, 144, 0.07)"
  critical-fg-light: "#9f1239"
  critical-bg-light: "#ffe4e6"
  high-fg-light: "#9a3412"
  high-bg-light: "#ffedd5"
  medium-fg-light: "#854d0e"
  medium-bg-light: "#fef9c3"
  low-fg-light: "#166534"
  low-bg-light: "#dcfce7"
  unknown-fg-light: "#3f3f46"
  unknown-bg-light: "#e4eef6"
typography:
  display:
    fontFamily: "Plus Jakarta Sans, Segoe UI, sans-serif"
    fontSize: "clamp(3.2rem, 8vw, 4.6rem)"
    fontWeight: 700
    lineHeight: 0.92
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Plus Jakarta Sans, Segoe UI, sans-serif"
    fontSize: "28px"
    fontWeight: 650
    lineHeight: 1.15
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Plus Jakarta Sans, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Plus Jakarta Sans, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
  lede:
    fontFamily: "Plus Jakarta Sans, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
  label:
    fontFamily: "Plus Jakarta Sans, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "normal"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
rounded:
  code: "4px"
  sm: "8px"
  mark: "9px"
  md: "10px"
  lg: "12px"
  callout: "14px"
  xl: "18px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "28px"
  2xl: "48px"
components:
  button-filter:
    backgroundColor: "transparent"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "40px"
    typography: "{typography.label}"
  button-filter-pressed:
    backgroundColor: "color-mix(in srgb, {colors.cyan} 16%, {colors.bg-raised})"
    textColor: "{colors.text}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "40px"
  button-text:
    backgroundColor: "transparent"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "40px"
  button-icon:
    backgroundColor: "transparent"
    textColor: "{colors.ice}"
    rounded: "{rounded.md}"
    size: "40px"
  input-search:
    backgroundColor: "{colors.bg-raised}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "40px"
  nav-link:
    backgroundColor: "transparent"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.sm}"
    padding: "8px 10px"
  nav-link-current:
    textColor: "{colors.cyan}"
    rounded: "{rounded.sm}"
    padding: "8px 10px"
  pill-critical:
    backgroundColor: "{colors.critical-bg}"
    textColor: "{colors.critical-fg}"
    rounded: "{rounded.pill}"
    padding: "0 8px"
    height: "22px"
  pill-high:
    backgroundColor: "{colors.high-bg}"
    textColor: "{colors.high-fg}"
    rounded: "{rounded.pill}"
    padding: "0 8px"
    height: "22px"
  pill-medium:
    backgroundColor: "{colors.medium-bg}"
    textColor: "{colors.medium-fg}"
    rounded: "{rounded.pill}"
    padding: "0 8px"
    height: "22px"
  pill-low:
    backgroundColor: "{colors.low-bg}"
    textColor: "{colors.low-fg}"
    rounded: "{rounded.pill}"
    padding: "0 8px"
    height: "22px"
  pill-unknown:
    backgroundColor: "{colors.unknown-bg}"
    textColor: "{colors.unknown-fg}"
    rounded: "{rounded.pill}"
    padding: "0 8px"
    height: "22px"
  callout:
    backgroundColor: "{colors.bg-raised}"
    textColor: "{colors.text}"
    rounded: "{rounded.callout}"
    padding: "16px 18px 18px"
  swarm-stage:
    backgroundColor: "{colors.bg-raised}"
    rounded: "{rounded.xl}"
  rail:
    backgroundColor: "{colors.bg-rail}"
    rounded: "{rounded.xl}"
    padding: "18px 16px 20px"
    width: "300px"
  feed-item:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
    padding: "18px 12px 16px"
---

# Design System: patchmageddon

## Overview

**Creative North Star: "The Night-Shift Triage Console"**

Patchmageddon is a dark midnight console for platform and security engineers scanning the agent stack. The default ground is navy, crossed by a faint cyan hairline grid. Ice-blue filaments, a luminous orbital swarm, and emerald live dots carry the watch. Amber marks critical and high on the swarm and the triage rail. Severity pills keep their own paired foreground and background so the word and the color travel together.

The layout is dense and operational. A sticky header holds the orbital mark, the wordmark, Feed, Projects, About, and the theme toggle. Home opens on the advisory count, the line "What to patch in the agent stack.", the swarm, and a triage rail. Filters and the feed follow. Advisory pages lead with the upgrade callout. Project pages keep search, severity filters, and a per-project RSS link. A light theme remaps the same roles onto cooler ice paper.

Confirmed rejections: the old Linear reading-list look, hazard stripes, and apocalypse imagery. Personality stays in the name, the orbital mark, and one line of copy.

**Key Characteristics:**
- Midnight navy ground (`#050914`) with a 44px cyan hairline grid
- Ice-blue structure, emerald live status, amber for critical and high on swarm and rail
- Plus Jakarta Sans for UI; JetBrains Mono for IDs, versions, CVSS, and code
- Thin-stroke geometric icons at 16px, 1.5 stroke, in cyan, ice, teal, periwinkle, and amber
- Hairline borders, 18px stages, pill filters, and a sticky triage rail from 1100px

## Colors

The palette is a night console: cool navy surfaces, ice text, and a small set of luminous accents. Dark is the default. `[data-theme="light"]` remaps every role.

### Primary
- **Signal Cyan** (`#5ee7ff`): Current nav, pressed filters, input focus, swarm filaments, horizontal bar fills, and the orbital mark. Light theme remaps to `#0e7490`.
- **Ice Blue** (`#9ad8ff`): Hero label, rail mission, theme-toggle icon, and medium swarm nodes. Light theme remaps to `#0369a1`.

### Secondary
- **Live Teal** (`#5eead4`): Patch-status icons, low-severity swarm nodes, and the "fixed version listed" split. Light theme remaps to `#0f766e`.
- **Watch Periwinkle** (`#a5b4fc`): Time-window icons, model-server category icons, and unlit swarm nodes. Light theme remaps to `#4338ca`.

### Tertiary
- **Alert Amber** (`#f5c16c`): Critical and high swarm nodes, rail dots, severity-filter icon, and high pill foreground. Light theme remaps to `#b45309`.
- **Live Emerald** (`#34d399`): The pulsing live dot and the live rail dot. Light theme remaps to `#047857`.
- **Critical Rose** (`#ffb4ab` on `#3d1718`): Critical pills, meters, and chart segments.
- **High Amber** (`#f5c16c` on `#3a2a12`): High pills, meters, and chart segments.
- **Medium Gold** (`#f8e29a` on `#332c12`): Medium pills, meters, and chart segments.
- **Low Mint** (`#9af0c4` on `#123028`): Low pills, meters, and chart segments.
- **Unknown Slate** (`#c9d7e6` on `#1b2838`): Unknown pills, meters, and chart segments.

### Neutral
- **Midnight Ground** (`#050914`): Page background. Light: `#eef5fb`.
- **Raised Navy** (`#0b1424`): Swarm stage, inputs, selects, and the upgrade callout. Light: `#f7fbff`.
- **Rail Navy** (`#08111d`): Triage rail. Light: `#e7f0f8`.
- **Ice Text** (`#e7f3ff`): Primary copy. Light: `#102033`.
- **Secondary Ice** (`#a9c0d6`): Nav, lede, meta, and idle controls. Light: `#35506a`.
- **Tertiary Ice** (`#8aa3bb`): Timestamps, counts, and status. Light: `#4d6780`.
- **Hairline** (`rgba(125, 211, 252, 0.14)`): Borders and rules. Strong hairline is `rgba(125, 211, 252, 0.28)`. Light: `rgba(14, 74, 110, 0.14)` and `rgba(14, 74, 110, 0.26)`.
- **Focus Sky** (`#7dd3fc`): 2px focus ring. Light: `#0369a1`.
- **Grid Filament** (`rgba(94, 231, 255, 0.045)`): Body grid. Light: `rgba(14, 116, 144, 0.07)`.

### Named Rules
**The Night Ground Rule.** Dark midnight is the default. Light keeps the same layout and remaps every token; it does not invent a second layout.

**The Severity Pair Rule.** Severity is never color alone. Pills, meters, and chart legends carry the severity word or a labeled count beside the color.

**The Amber Watch Rule.** On the swarm and the triage rail, critical and high collapse to amber. Pills, meters, and charts keep critical rose distinct from high amber.

## Typography

**Display Font:** Plus Jakarta Sans (with Segoe UI, sans-serif)
**Body Font:** Plus Jakarta Sans (with Segoe UI, sans-serif)
**Label/Mono Font:** JetBrains Mono (with ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)

**Character:** Geometric sans, self-hosted, weights 400 to 700. Tight tracking on headings. Tabular numerals on the body. Mono is reserved for identifiers and versions.

### Hierarchy
- **Display** (700, `clamp(3.2rem, 8vw, 4.6rem)`, 0.92, -0.04em): Home window count only.
- **Headline** (650, 28px / 32px from 720px, 1.15, -0.03em): Page titles. The triage rail title uses 28px at -0.03em.
- **Title** (600, 16px, 1.4, -0.015em): Advisory titles in the feed. Overview and feed section headings are 20px / 600 / -0.02em.
- **Body** (400, 15px, 1.5): Default copy. Advisory prose is 16px / 1.6 at 68ch. Markdown is 15px / 1.6 at 72ch. Lede is 16px / 1.5 at 62ch in secondary ice.
- **Label** (500, 13px): Field labels, nav, filter chips, timestamps, and status.
- **Mono** (400, 12.5px): CVE ids, GHSA ids, versions, ecosystems, and CVSS.

### Named Rules
**The Two Face Rule.** Plus Jakarta Sans carries UI. JetBrains Mono carries IDs, versions, CVSS, and code. Body copy stays in the sans.

**The Count Display Rule.** Display scale belongs to the home window count. Other pages open on the 28px headline.

## Layout

The content wrap is `min(1120px, calc(100% - 32px))`, widening to `calc(100% - 64px)` from 720px. Home from 1100px uses `min(1320px, calc(100% - 48px))` so a 300px triage rail can sit beside the feed with a 24px column gap.

The header is sticky, 64px tall, with a 1px bottom hairline. Below 560px it wraps: brand on the first row, nav and theme toggle on the second.

Home stacks count, swarm, rail, filters, feed, then the last-90-days overview. From 720px the hero splits into count and swarm (`0.86fr / 1.14fr`). From 1100px the rail is sticky under the header. Feed items become a 112px severity column plus title from 720px. Filter rows become three columns from 720px. Stats sit in two columns, then four from 720px.

Spacing rhythm is 8 / 12 / 16 / 28. Main padding is 28px 0 16px. Feed items pad 18px 12px 16px. The footer sits 64px below content.

## Elevation & Depth

Depth is tonal and hairline first. Raised navy holds the swarm and inputs. Rail navy holds triage. Soft offset shadows lift the swarm stage, the upgrade callout, and the swarm tooltip. Controls carry a tight 1px cyan ring plus a short drop. Hover on feed rows uses a cyan wash and an inset hairline. Glow is reserved for live dots, severity dots, the mark, pressed filters, and the swarm core.

### Shadow Vocabulary
- **Stage lift** (`box-shadow: 0 10px 30px rgba(2, 8, 20, 0.45)`): Swarm stage, upgrade callout, swarm tooltip. Light: `0 10px 24px rgba(16, 42, 67, 0.08)`.
- **Control rest** (`box-shadow: 0 0 0 1px rgba(94, 231, 255, 0.04), 0 8px 18px rgba(2, 8, 20, 0.28)`): Theme toggle, search, and selects. Light: `0 1px 2px rgba(16, 42, 67, 0.06)`.
- **Mark glow** (`box-shadow: 0 0 18px rgba(94, 231, 255, 0.18)`): Orbital mark tile.
- **Live halo** (`box-shadow: 0 0 0 4px color-mix(in srgb, var(--emerald) 22%, transparent), 0 0 12px var(--emerald)`): Live status dot.
- **Pressed filter** (`box-shadow: 0 0 16px rgba(94, 231, 255, 0.16)`): Selected severity chip and hovered theme toggle.

### Named Rules
**The Hairline Depth Rule.** Surfaces separate with 1px ice borders and tonal navy steps. Shadows stay soft and offset. Glow marks live state, selection, and the swarm.

## Shapes

Corners stay modest. Code chips use 4px. Nav, skip, and pre blocks use 8px. The mark tile uses 9px. Inputs, the theme toggle, project rows, and the swarm tooltip use 10px. Feed items use 12px. The upgrade callout uses 14px. Swarm stage and triage rail use 18px. Filters, pills, dots, meters, and bars are fully pill. Icons are 24-viewBox geometric strokes at 1.5, round caps and joins, drawn at 16px (22px in the mark).

## Components

Controls are quiet at rest and cyan when selected. Hover shifts border to the strong hairline and, on rows, a cyan wash.

### Buttons
- **Shape:** Filter and text buttons are pills (999px), min-height 40px, padding 0 12px, 13px / 500.
- **Filter idle:** Transparent fill, secondary ice text, 1px hairline.
- **Filter pressed:** Cyan-tinted raised fill, ice text, cyan border, 16px cyan glow.
- **Text button:** Same idle treatment as a filter chip. Used for Clear filters and Show more.
- **Icon button:** 40px square, 10px radius, ice icon, control shadow. Hover adds the cyan glow.
- **Hover / Focus:** Border to strong hairline; 160ms ease `cubic-bezier(0.16, 1, 0.3, 1)`. Focus-visible is a 2px focus ring, 2px offset.

### Chips
- **Severity pill:** 22px min-height, pill radius, 12px / 600, severity foreground on severity background. The word is always present.
- **Severity filter:** Pill chip with a 7px glowing severity dot plus the label.

### Cards / Containers
- **Feed item:** No fill at rest, bottom hairline, 12px radius. Hover wash and inset hairline. Title 16px / 600. Meta 13px tertiary with project links, fixed-version line, and mono id.
- **Upgrade callout:** Raised navy, 14px radius, hairline, stage lift, padding 16px 18px 18px.
- **Swarm stage:** Raised navy, 18px radius, hairline, stage lift, cyan radial core. Canvas height 320px, 380px from 720px.
- **Triage rail:** Rail navy, 18px radius, hairline, padding 18px 16px 20px. Activity list with a cyan-to-transparent spine and glowing 9px dots.
- **Project row:** Hairline bottom, 10px radius, hover wash. Name 600. Summary 14px secondary.

### Inputs / Fields
- **Style:** 40px height, 10px radius, raised fill, hairline, control shadow, 14px type, cyan caret.
- **Focus:** Cyan border and `0 0 0 3px` cyan mix at 18%.
- **Placeholder:** Tertiary ice.

### Navigation
- **Style:** Sticky blurred header (`color-mix` of ground at 86%, 14px blur). Brand 16px / 650 / -0.03em beside a 28px mark tile.
- **Links:** 14px / 500, secondary ice, 8px radius, padding 8px 10px. Hover fills with the cyan wash. Current page is cyan.
- **Mobile:** Below 560px the nav wraps full width under the brand.

### Swarm
Watchlist projects with advisories orbit a cyan core. Node size grows with advisory count. Critical and high nodes are amber; medium ice; low teal. Filaments run from the core to each node. The eight busiest projects are labeled, and a short color legend sits under the stage. Hover shows a tooltip; click filters the feed to that project and updates the URL. Under 600px the stage becomes a ranked bar list. Reduced motion freezes the orbit and leaves a still frame.

### Activity rail
Triage heading, ice mission line, three activity rows, then the Needs a look list ranked by critical, then no fixed version, then newest. Category counts follow, sorted by advisory count. The critical and no-fixed-version lines filter the feed in place. Dots glow: emerald for live, amber for critical, cyan for ice. Category rows carry the thin-stroke category icon and a tabular count.

### Charts
Last-90-days overview uses a ruled stat strip, stacked weekly bars in severity foregrounds, a 132px severity donut, cyan horizontal bars, and a teal / ice / amber fix split. Each chart has a data table behind a summary disclosure.

## Do's and Don'ts

### Do:
- **Do** default to midnight ground `#050914` with the 44px cyan hairline grid, and remap the same roles under `[data-theme="light"]`.
- **Do** self-host Plus Jakarta Sans (400–700) and JetBrains Mono (400–500).
- **Do** pair every severity color with the severity word or a labeled count.
- **Do** draw icons as 1.5-stroke geometric SVGs in cyan, ice, teal, periwinkle, or amber.
- **Do** keep the live emerald dot, swarm orbit, and filter transitions on the 160ms / 2.4s ease, and freeze them under `prefers-reduced-motion: reduce`.
- **Do** keep filters, the theme toggle, and feed titles keyboard reachable, with a 2px focus ring.

### Don't:
- **Don't** return to the Linear reading-list look, Inter as the UI face, or a near-black and white severity-only palette.
- **Don't** use hazard stripes, apocalypse imagery, or marketing display type.
- **Don't** encode severity by color alone.
- **Don't** set body copy in JetBrains Mono.
- **Don't** introduce a second icon stroke weight or filled icon set.
- **Don't** drop the hairline border language for heavy cards or nested card stacks.
