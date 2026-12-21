import type { Advisory, Dataset } from "./types.js";

export function isDuplicateStub(advisory: Pick<Advisory, "title" | "summary">): boolean {
  return advisory.title.startsWith("Duplicate Advisory") || advisory.summary.startsWith("Duplicate Advisory");
}

export function isListedAdvisory(advisory: Advisory): boolean {
  if (advisory.withdrawnAt) return false;
  if (isDuplicateStub(advisory)) return false;
  return true;
}

export function listedAdvisories(advisories: Advisory[]): Advisory[] {
  return advisories.filter(isListedAdvisory);
}

export function listedDataset(dataset: Dataset): Dataset {
  return { ...dataset, advisories: listedAdvisories(dataset.advisories) };
}
