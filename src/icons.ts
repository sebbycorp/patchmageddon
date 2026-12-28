const STROKE = `fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"`;

const PATHS: Record<string, string> = {
  mark: `<circle cx="12" cy="12" r="2.1"/><ellipse cx="12" cy="12" rx="8.2" ry="3.4" transform="rotate(-28 12 12)"/><ellipse cx="12" cy="12" rx="8.2" ry="3.4" transform="rotate(38 12 12)"/><circle cx="19.4" cy="8.2" r="1.05" fill="currentColor" stroke="none"/>`,
  search: `<circle cx="11" cy="11" r="5.25"/><path d="M15.2 15.2 20 20"/>`,
  filter: `<path d="M4 6.5h16M7 12h10M10 17.5h4"/>`,
  clock: `<circle cx="12" cy="12" r="7.25"/><path d="M12 8.2V12l2.6 1.8"/>`,
  patch: `<path d="M12 4.5 19 8v5.2c0 3.4-2.6 5.8-7 6.8-4.4-1-7-3.4-7-6.8V8l7-3.5Z"/><path d="m9.2 12.1 1.9 1.9 3.8-4"/>`,
  alert: `<path d="M12 4.8 20.2 19H3.8L12 4.8Z"/><path d="M12 10v4.2"/><circle cx="12" cy="16.6" r="0.7" fill="currentColor" stroke="none"/>`,
  check: `<circle cx="12" cy="12" r="7.25"/><path d="m8.6 12.2 2.3 2.3 4.6-4.8"/>`,
  radar: `<circle cx="12" cy="12" r="7.25"/><circle cx="12" cy="12" r="3.4"/><path d="M12 12 17.4 7.4"/>`,
  layers: `<path d="m12 4.6 8 4.2-8 4.2-8-4.2 8-4.2Z"/><path d="m4 12.4 8 4.2 8-4.2"/><path d="m4 16.2 8 4.2 8-4.2"/>`,
  box: `<path d="M4.8 8.2 12 4.6l7.2 3.6v7.6L12 19.4 4.8 15.8V8.2Z"/><path d="M12 12.2V19.4M4.8 8.2 12 12.2l7.2-4"/>`,
  server: `<rect x="4.5" y="5" width="15" height="5.2" rx="1.2"/><rect x="4.5" y="13.8" width="15" height="5.2" rx="1.2"/><circle cx="8" cy="7.6" r="0.7" fill="currentColor" stroke="none"/><circle cx="8" cy="16.4" r="0.7" fill="currentColor" stroke="none"/>`,
  shield: `<path d="M12 4.4 19 7.2v5.1c0 3.6-2.8 6.2-7 7.3-4.2-1.1-7-3.7-7-7.3V7.2L12 4.4Z"/>`,
  cube: `<path d="M12 3.8 19.2 8v8L12 20.2 4.8 16V8L12 3.8Z"/><path d="M12 12.1 19.2 8M12 12.1 4.8 8M12 12.1V20.2"/>`,
  rss: `<circle cx="7" cy="17" r="1.3" fill="currentColor" stroke="none"/><path d="M6.2 12.2A6.6 6.6 0 0 1 12.8 18.8"/><path d="M6.2 7.4A11.4 11.4 0 0 1 17.6 18.8"/>`,
  sun: `<circle cx="12" cy="12" r="3.1"/><path d="M12 3.4v1.8M12 18.8v1.8M3.4 12h1.8M18.8 12h1.8M5.8 5.8l1.3 1.3M16.9 16.9l1.3 1.3M5.8 18.2l1.3-1.3M16.9 7.1l1.3-1.3"/>`,
  moon: `<path d="M14.2 4.4a7.2 7.2 0 1 0 5.4 10.8 5.8 5.8 0 0 1-5.4-10.8Z"/>`,
  pulse: `<path d="M3.5 12h3.2l1.8-4.6 3.2 9.2 2.1-4.6H20.5"/>`,
  folder: `<path d="M4.5 8.2h5l1.6 1.8H19.5v8.2H4.5V8.2Z"/>`,
  copy: `<rect x="8.2" y="8.2" width="10.2" height="10.2" rx="1.6"/><path d="M15.6 8.2V6.6A1.6 1.6 0 0 0 14 5H6.6A1.6 1.6 0 0 0 5 6.6V14a1.6 1.6 0 0 0 1.6 1.6H8.2"/>`,
};

export type IconName = keyof typeof PATHS;

export function icon(name: IconName, className = "icon"): string {
  const body = PATHS[name] ?? PATHS.radar;
  return `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" ${STROKE}>${body}</svg>`;
}

export function categoryIcon(categoryId: string): string {
  if (categoryId === "mcp") return icon("layers", "icon icon-cyan");
  if (categoryId === "framework") return icon("cube", "icon icon-teal");
  if (categoryId === "gateway") return icon("radar", "icon icon-ice");
  if (categoryId === "model-server") return icon("server", "icon icon-peri");
  if (categoryId === "infra") return icon("shield", "icon icon-cyan");
  if (categoryId === "sandbox") return icon("box", "icon icon-amber");
  return icon("folder", "icon icon-ice");
}
