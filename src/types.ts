export const SEVERITIES = ["critical", "high", "medium", "low", "unknown"] as const;

export type Severity = (typeof SEVERITIES)[number];

export type SourceName = "github" | "osv" | "nvd";

export type Ecosystem =
  | "PyPI"
  | "npm"
  | "Go"
  | "NuGet"
  | "crates.io"
  | "Maven"
  | "RubyGems"
  | "Packagist"
  | "GIT";

export type WatchPackage = {
  ecosystem: Ecosystem;
  name: string;
};

export type WatchProject = {
  id: string;
  name: string;
  category: string;
  summary: string;
  homepage: string;
  repo: string | null;
  packages: WatchPackage[];
};

export type WatchCategory = {
  id: string;
  name: string;
  description: string;
};

export type Watchlist = {
  version: 1;
  categories: WatchCategory[];
  projects: WatchProject[];
};

export type AffectedPackage = {
  projectId: string;
  ecosystem: string;
  packageName: string;
  vulnerableRange: string | null;
  fixedVersion: string | null;
};

export type Advisory = {
  id: string;
  ghsaId: string | null;
  cveId: string | null;
  aliases: string[];
  title: string;
  summary: string;
  details: string;
  severity: Severity;
  cvssScore: number | null;
  cvssVector: string | null;
  publishedAt: string;
  updatedAt: string;
  withdrawnAt: string | null;
  whatToDo: string;
  affected: AffectedPackage[];
  references: string[];
  sources: SourceName[];
  advisoryType: string | null;
  projectIds: string[];
};

export type Dataset = {
  generatedAt: string;
  lookbackDays: number;
  windowStart: string;
  advisories: Advisory[];
};

export type RawPackage = {
  ecosystem: string;
  packageName: string;
  vulnerableRange: string | null;
  fixedVersion: string | null;
  source: SourceName;
};

export type RawAdvisory = {
  ids: string[];
  summary: string;
  details: string;
  severity: Severity | null;
  cvssScore: number | null;
  cvssVector: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
  withdrawnAt: string | null;
  affected: RawPackage[];
  references: string[];
  source: SourceName;
  advisoryType: string | null;
  projectHints: string[];
};
