import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { escapeHtml } from "./format.js";

const CACHE_PATH = "data/title-translations.json";

const SEEDED: Record<string, string> = {
  "Inspector 2.20 不可信 MCP App iframe 通过焦点劫持截获宿主机密键入并回传":
    "Inspector 2.20: untrusted MCP App iframe hijacks focus, captures host secrets, and sends them back",
};

let cache: Record<string, string> | null = null;

export function looksNonEnglish(title: string): boolean {
  return /[\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/.test(title);
}

export function displayTitle(title: string, translations: Record<string, string> = loadTitleCache()): string {
  if (!looksNonEnglish(title)) return title;
  return translations[title] ?? SEEDED[title] ?? title;
}

export function renderTitleHtml(title: string): string {
  const escaped = escapeHtml(displayTitle(title));
  return escaped.replace(/`([^`]+)`/g, "<code>$1</code>");
}

export function loadTitleCache(): Record<string, string> {
  if (cache) return cache;
  const merged = { ...SEEDED };
  if (existsSync(CACHE_PATH)) {
    try {
      const parsed = JSON.parse(readFileSync(CACHE_PATH, "utf8")) as Record<string, string>;
      for (const [key, value] of Object.entries(parsed)) {
        if (key && value) merged[key] = value;
      }
    } catch {
      // Keep the seeded translations if the cache file is unreadable.
    }
  }
  cache = merged;
  return merged;
}

export function translatedTitleMap(titles: string[]): Record<string, string> {
  const translations = loadTitleCache();
  const mapped: Record<string, string> = {};
  for (const title of titles) mapped[title] = displayTitle(title, translations);
  return mapped;
}

export async function fillTitleCache(titles: string[]): Promise<void> {
  const translations = { ...loadTitleCache() };
  let changed = false;
  for (const title of titles) {
    if (!looksNonEnglish(title) || translations[title]) continue;
    const translated = await translateTitle(title);
    if (!translated || translated === title) continue;
    translations[title] = translated;
    changed = true;
  }
  if (!changed) return;
  mkdirSync(dirname(CACHE_PATH), { recursive: true });
  writeFileSync(CACHE_PATH, `${JSON.stringify(translations, null, 2)}\n`);
  cache = translations;
}

async function translateTitle(title: string): Promise<string | null> {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(title)}&langpair=zh|en`;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const payload = (await response.json()) as { responseData?: { translatedText?: string } };
    const text = payload.responseData?.translatedText?.trim() ?? "";
    if (!text || looksNonEnglish(text)) return null;
    return text;
  } catch {
    return null;
  }
}
