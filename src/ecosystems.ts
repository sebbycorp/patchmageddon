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
    github: "GitHub",
    docker: "Docker",
    envoy: "Envoy",
    "envoy proxy": "Envoy",
    other: "other",
  };
  return map[folded] ?? value;
}
