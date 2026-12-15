import { readFileSync } from "node:fs";
import type { Ecosystem, Watchlist, WatchProject } from "./types.js";

const ECOSYSTEMS = new Set<Ecosystem>([
  "PyPI",
  "npm",
  "Go",
  "NuGet",
  "crates.io",
  "Maven",
  "RubyGems",
  "Packagist",
  "GIT",
]);

const PROJECT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export function loadWatchlist(path: string): Watchlist {
  const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
  return validateWatchlist(parsed);
}

export function validateWatchlist(input: unknown): Watchlist {
  if (!isRecord(input)) throw new Error("Watchlist must be an object.");
  if (input.version !== 1) throw new Error("Watchlist version must be 1.");
  if (!Array.isArray(input.categories) || input.categories.length === 0) {
    throw new Error("Watchlist needs at least one category.");
  }
  if (!Array.isArray(input.projects) || input.projects.length === 0) {
    throw new Error("Watchlist needs at least one project.");
  }

  const categories = input.categories.map((category, index) => {
    if (!isRecord(category)) throw new Error(`Category ${index} is not an object.`);
    const id = requiredString(category.id, `categories[${index}].id`);
    const name = requiredString(category.name, `categories[${index}].name`);
    const description = requiredString(category.description, `categories[${index}].description`);
    if (!PROJECT_ID.test(id)) throw new Error(`Category id "${id}" must be kebab-case.`);
    return { id, name, description };
  });

  const categoryIds = new Set<string>();
  for (const category of categories) {
    if (categoryIds.has(category.id)) throw new Error(`Duplicate category id "${category.id}".`);
    categoryIds.add(category.id);
  }

  const projects = input.projects.map((project, index) => parseProject(project, index, categoryIds));
  const projectIds = new Set<string>();
  for (const project of projects) {
    if (projectIds.has(project.id)) throw new Error(`Duplicate project id "${project.id}".`);
    projectIds.add(project.id);
  }

  return { version: 1, categories, projects };
}

function parseProject(input: unknown, index: number, categoryIds: Set<string>): WatchProject {
  if (!isRecord(input)) throw new Error(`Project ${index} is not an object.`);
  const id = requiredString(input.id, `projects[${index}].id`);
  if (!PROJECT_ID.test(id)) throw new Error(`Project id "${id}" must be kebab-case.`);
  const name = requiredString(input.name, `projects[${index}].name`);
  const category = requiredString(input.category, `projects[${index}].category`);
  if (!categoryIds.has(category)) throw new Error(`Project "${id}" uses unknown category "${category}".`);
  const summary = requiredString(input.summary, `projects[${index}].summary`);
  const homepage = requiredString(input.homepage, `projects[${index}].homepage`);
  if (!homepage.startsWith("https://")) {
    throw new Error(`Project "${id}" homepage must be an https URL.`);
  }
  const repo = input.repo === null || input.repo === undefined ? null : requiredString(input.repo, `projects[${index}].repo`);
  if (repo !== null && !REPO.test(repo)) throw new Error(`Project "${id}" repo must look like owner/name.`);
  if (!Array.isArray(input.packages)) throw new Error(`Project "${id}" packages must be an array.`);
  const packages = input.packages.map((pkg, pkgIndex) => {
    if (!isRecord(pkg)) throw new Error(`Project "${id}" package ${pkgIndex} is not an object.`);
    const ecosystem = requiredString(pkg.ecosystem, `projects[${index}].packages[${pkgIndex}].ecosystem`);
    if (!ECOSYSTEMS.has(ecosystem as Ecosystem)) {
      throw new Error(`Project "${id}" has unknown ecosystem "${ecosystem}".`);
    }
    const packageName = requiredString(pkg.name, `projects[${index}].packages[${pkgIndex}].name`);
    return { ecosystem: ecosystem as Ecosystem, name: packageName };
  });
  if (packages.length === 0 && repo === null) {
    throw new Error(`Project "${id}" needs a package or a GitHub repo.`);
  }
  return { id, name, category, summary, homepage, repo, packages };
}

export function canonicalEcosystem(value: string): string {
  const folded = value.trim().toLowerCase();
  const map: Record<string, string> = {
    pypi: "PyPI",
    pip: "PyPI",
    npm: "npm",
    go: "Go",
    nuget: "NuGet",
    rust: "crates.io",
    "crates.io": "crates.io",
    maven: "Maven",
    rubygems: "RubyGems",
    composer: "Packagist",
    packagist: "Packagist",
    git: "GIT",
  };
  return map[folded] ?? value;
}

export function packageKey(ecosystem: string, name: string): string {
  const eco = canonicalEcosystem(ecosystem);
  const folded = eco === "Go" || eco === "GIT" ? name : name.toLowerCase();
  return `${eco}:${folded}`;
}

export function githubEcosystem(ecosystem: Ecosystem): string | null {
  const map: Record<Ecosystem, string | null> = {
    PyPI: "pip",
    npm: "npm",
    Go: "go",
    NuGet: "nuget",
    "crates.io": "rust",
    Maven: "maven",
    RubyGems: "rubygems",
    Packagist: "composer",
    GIT: null,
  };
  return map[ecosystem];
}

export function osvEcosystem(ecosystem: Ecosystem): string {
  return ecosystem;
}

function requiredString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${label} must be a non-empty string.`);
  }
  return value.trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
