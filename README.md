# patchmageddon

Patchmageddon is a static site of patch status and security advisories for the AI agent stack. It covers MCP SDKs and servers, agent frameworks, LLM gateways, model servers, and Kubernetes and Envoy. The domain is [patchmageddon.ai](https://patchmageddon.ai). The home page is a status board: one tile per watched project, with whether to act and which version to run. The full advisory feed is at `/advisories/`.

A daily GitHub Action fetches the GitHub Advisory Database and OSV.dev, writes `data/advisories.json` when the list changes, builds the site, and deploys it to Cloudflare Workers static assets.

The title on each advisory is the vendor summary. What to do is the fixed version from the advisory, written as an upgrade line. The feed keeps advisories published in the last 90 days and merges records that share a CVE or GHSA id. Duplicate GitHub stubs and withdrawn advisories stay out of the site, the charts, and the feeds.

## Local development

```bash
npm ci
npm test
npm run build
npx wrangler dev
```

`npm run fetch` refreshes `data/advisories.json`. Set `GITHUB_TOKEN` if you have one. Without a token the script uses the unauthenticated GitHub rate limit, which is too small for the full watchlist. OSV does not need a token.

`npm run dev` is `wrangler dev`. Build first so `dist/` exists.

## Watchlist

`watchlist.json` is the list of projects, packages, and GitHub repos. Categories are `mcp`, `framework`, `gateway`, `model-server`, and `infra`. Add a project there. The next refresh queries it.

SGLang is on the list next to vLLM, Ollama, llama.cpp, and Text Generation Inference. The Envoy AI Gateway repo now lives at `theagentrouter/agent-router`. Advisories for the Go module are still filed as `github.com/envoyproxy/ai-gateway`, and the watchlist queries both.

## Data

`data/advisories.json` is the normalized dataset. The site publishes the listed records at `/advisories.json`, with absolute URLs and project names filled in. `/rss.xml` and `/atom.xml` list them too. Each project page also publishes `/projects/<slug>/rss.xml`.

NVD is off unless `NVD_API_KEY` is set. The refresh then fills missing CVSS scores for up to 30 CVEs. A range written as `< 1.2.3` is treated as fixed in 1.2.3 when the advisory does not name a patched release. A range written as `<= 1.2.3` is not.

## Deploy

Two Workers:

- `patchmageddon` serves `dist/` as static assets on `patchmageddon.ai`. Requests for those files do not run a Worker script.
- `patchmageddon-www` answers `www.patchmageddon.ai` with a 301 to the apex. Those requests do count as Worker invocations.

`wrangler.jsonc` and `wrangler.www.jsonc` set the custom domains. Wrangler creates the DNS records when the zone is on the same account and the hostname has no conflicting record.

### GitHub secrets

| Secret | Required | Purpose |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | yes | Deploy both Workers and attach the custom domains |
| `CLOUDFLARE_ACCOUNT_ID` | yes | The account that owns the `patchmageddon.ai` zone |
| `NVD_API_KEY` | no | Fill missing CVSS scores during refresh |

`GITHUB_TOKEN` is created by Actions. The refresh workflow uses it to read the advisory API and to push `data/advisories.json`.

### Cloudflare API token

Create a custom token on the account that owns the zone:

- Account, Workers Scripts, Edit
- Account, Account Settings, Read
- Zone `patchmageddon.ai`, Zone, Read
- Zone, DNS, Edit
- Zone, Workers Routes, Edit

### One-time setup

1. Confirm the `patchmageddon.ai` zone is on that Cloudflare account. Leave the apex and `www` without an existing CNAME or A record. Custom domains create those records, and an existing CNAME blocks them.
2. Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to the GitHub repo secrets. Add `NVD_API_KEY` only if you want CVSS enrichment.
3. Push to `main`, or run the Deploy workflow. It builds `dist/` and runs `wrangler deploy` for the site and the www redirect.
4. If `main` requires a pull request, let GitHub Actions bypass that rule for the daily data commit. Otherwise the refresh push fails.

The Deploy workflow runs on every push to `main`. The Refresh workflow runs daily at 11:17 UTC and from the Actions tab. A push made with `GITHUB_TOKEN` does not start another workflow, so Refresh deploys itself when the advisory file changes.

## Checks

```bash
npm run typecheck
npm test
npm run build
npx wrangler deploy --dry-run
npx wrangler deploy --config wrangler.www.jsonc --dry-run
```

CI runs those on pull requests. Set `WRANGLER_SEND_METRICS=false` in CI. The workflows already do.
