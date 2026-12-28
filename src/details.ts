const DROP_HEADING = /^(severity|affected|affected versions|impacted versions)$/i;

export function stripRepeatedAdvisorySections(details: string): string {
  const lines = details.replace(/\r\n/g, "\n").split("\n");
  const kept: string[] = [];
  let skipping = false;
  let skipLevel = 0;

  for (const line of lines) {
    const heading = /^(#{1,4})\s+(.+?)\s*$/.exec(line.trim());
    if (heading) {
      const level = heading[1]?.length ?? 1;
      const title = (heading[2] ?? "").replace(/[:#]+$/g, "").trim();
      if (DROP_HEADING.test(title)) {
        skipping = true;
        skipLevel = level;
        continue;
      }
      if (skipping && level <= skipLevel) skipping = false;
    }
    if (!skipping) kept.push(line);
  }

  return kept.join("\n").replace(/^\s+/, "").replace(/\n{3,}/g, "\n\n").trim();
}
