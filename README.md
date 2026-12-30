# Chand Shod? (چند شد؟) v2.0

A Bun, TypeScript, and Hono scraping engine and REST API for Iranian financial markets, foreign exchange, cryptocurrencies, gold, and coins sourced from TGJU (`tgju.org`), paired with a bilingual (English / Persian RTL) WebUI control console, crash-safe persistence, Docker support, and Vercel Free Tier deployment.

- **Live Deployment (Vercel):** [https://chand-shod.vercel.app](https://chand-shod.vercel.app)
- **Persian Documentation:** [readme_fa.md](readme_fa.md)
- **Full Deployment & Legacy v1.0 Decommissioning Guide (EN):** [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- **Full Deployment & Legacy v1.0 Decommissioning Guide (FA):** [docs/DEPLOYMENT_FA.md](docs/DEPLOYMENT_FA.md)

---

## Previews

### Public Market Stage

| Markets Dashboard (Dark) | Spreads Comparison |
| :---: | :---: |
| ![Markets Dashboard](docs/01-markets-dashboard-dark.png) | ![Spreads Comparison](docs/02-spreads-comparison.png) |
| **Coin Bubble & Converter** | **Share Rate Card (BTC Candles)** |
| ![Coin Bubble Calculator](docs/03-coin-bubble-calculator.png) | ![Share Card Preview](docs/04-share-card-preview.png) |

<details>
<summary>Persian RTL & Light theme sources view</summary>

![Persian RTL Light Sources](docs/05-persian-rtl-light-sources.png)

</details>

### Admin Panel (`/admin`)

| API Keys & Rate Limits | Price Sources & Failover |
| :---: | :---: |
| ![Admin API Keys](docs/07-admin-api-keys.png) | ![Admin Price Sources](docs/08-admin-sources-config.png) |
| **Assets & Backup** | **Live Logs & Password** |
| ![Admin Assets & Backup](docs/09-admin-catalog.png) | ![Admin Live Logs](docs/10-admin-live-logs.png) |

<details>
<summary>Admin sign-in screen</summary>

![Admin Sign-In](docs/06-admin-login.png)

</details>

---

## Key Capabilities

1. **Crash-Safe Persistence Across Restarts (Zero Key Loss):**
   - **Self-hosted / Docker / Binaries:** Uses Bun's built-in `bun:sqlite` (`data/chand-shod.db`) with `PRAGMA journal_mode = WAL` and `PRAGMA synchronous = FULL`. Password hashes, API keys, usage counters, WebUI sessions, item toggles, and cached rates survive hard OS reboots and container recreations.
   - **Automatic Legacy v1.0 Migration:** First startup automatically imports existing `data/auth.json`, `data/config.json`, and `data/latest-rates.json` into SQLite and preserves the original files as `*.migrated.bak`.
   - **Vercel Free Tier Ready:** Auto-detects Upstash Redis (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`, free tier via Vercel Marketplace) for full stateful WebUI key management, or runs immediately in Zero-DB Stateless Mode using `ADMIN_PASSWORD`, `AUTH_SECRET`, and `API_KEYS` environment variables.
   - **Portable Key Backups:** Export and import JSON backup bundles from the WebUI or CLI (`bun run cli backup export/import`) to move hashed API keys across VPS, Docker, and Vercel without changing keys inside your bots.

2. **73 Financial Assets with Multi-Node TGJU Failover:**
   - **Fiat (`fiat`):** USD, EUR, GBP, AED, TRY, CNY, CAD, AUD, CHF, RUB, JPY, IQD, KWD, SAR, QAR, AFN, GEL, AZN, AMD, INR, MYR, THB, SEK, NOK, DKK.
   - **Cryptocurrencies (`crypto`):** BTC, ETH, USDT, SOL, TRON, TRX, DOGE, BNB, XRP, ADA, LTC, SHIB, DOT, AVAX, LINK, plus all three TGJU Gram crypto tokens (`GRAM1`, `GRAM2`, `TON`, `GRAM_CRYPTO`), exposing both Toman/Rial and global USD prices.
   - **Gold & Metals (`gold`):** `GERAM18`, `GERAM24`, `MESGHAL`, `GOLD_MELTED`, `TGJU_GOLD18`, `GOLD_740K`, `GOLD_MINI`, `ONS`, `SILVER_ONS`, `SILVER_999`, `SILVER_925`, `PLATINUM`, `PALLADIUM`, `PAXG`, `XAUT`.
   - **Coins & Bubbles (`coin`):** `SEKEE`, `SEKEB`, `NIM`, `ROB`, `GERAMI`, retail variants (`RETAIL_SEKEE`, `RETAIL_SEKEB`, `RETAIL_NIM`, `RETAIL_ROB`, `RETAIL_GERAMI`), and price bubbles (`SEKEB_BLUBBER`, `NIM_BLUBBER`, `ROB_BLUBBER`, `GERAMI_BLUBBER`).
   - **Automatic Failover & SSRF Protection:** Restricts upstream scraping to official `call1` through `call5.tgju.org` and `www.tgju.org` nodes, automatically failing over to sibling nodes on timeout or HTTP errors.

3. **Security Hardening:**
   - `scrypt` password hashing and SHA-256 hashed API keys (`csk_...`) verified with `crypto.timingSafeEqual`.
   - Sliding-window brute-force protection on `POST /api/auth/login` (HTTP 429 lockout after 5 failed attempts per 15 minutes).
   - Configurable per-API-key rate limiting (`RATE_LIMIT_PER_MINUTE`, default `120` requests/minute).
   - Automatic `Secure` session cookie flag over HTTPS and zero default-password leaks in unauthenticated HTTP 401 responses.

4. **Bilingual WebUI with Classic Mode Toggle:**
   - Default high-contrast Financial Terminal theme (Dark and Light) with instant **English / Persian (LTR/RTL)** switching.
   - Built-in **Terminal / Classic UI** header toggle switch to restore the purple synthwave look at any time.
   - Quick Asset Converter bar, Live API Tester with custom key input, SSE Live Logs console, Storage Engine badge, and 1-click JSON backup/restore.

---

## Project Structure

```text
Chand-Shod/
├── deploy/
│   └── chand-shod.service       # systemd unit template for Linux VPS
├── docs/
│   ├── DEPLOYMENT.md            # Complete English deployment & v1.0 decommissioning guide
│   └── DEPLOYMENT_FA.md         # Complete Persian deployment & v1.0 decommissioning guide
├── public/                      # Static WebUI assets (served by Bun, Vercel CDN, or embedded in binaries)
│   ├── assets/fonts/            # Locally bundled Outfit, JetBrains Mono, and Vazirmatn fonts
│   ├── index.html               # Semantic WebUI layout
│   ├── styles.css               # Financial Terminal stylesheet (Dark & Light, LTR & RTL)
│   ├── classic.css              # Classic Purple Synthwave mode override
│   ├── i18n.js                  # English and Persian translations
│   └── app.js                   # Frontend controller, SSE subscriber, converter, and backup tools
├── scripts/
│   ├── build-binaries.ts        # Cross-platform standalone executable compiler (bun build --compile)
│   ├── decommission-v1.sh       # Linux/macOS legacy v1.0 backup & cleanup script
│   ├── decommission-v1.ps1      # Windows legacy v1.0 backup & cleanup script
│   ├── docker-deploy.sh         # Docker Compose deploy, update, backup, and CLI helper
│   ├── install-linux.sh         # Interactive Linux VPS installer (Bun + systemd or PM2)
│   ├── vercel-deploy.sh         # Guided Vercel Free Tier deployment script
│   ├── start.sh                 # macOS/Linux local quick-start script
│   └── start.ps1                # Windows PowerShell local quick-start script
├── src/
│   ├── catalog/items.ts         # Typed catalog of all 73 assets and official TGJU node allowlist
│   ├── services/                # auth.ts, config.ts, logger.ts, rate-limit.ts, scraper.ts
│   ├── storage/                 # sqlite.ts, upstash.ts, env-stateless.ts, index.ts
│   ├── utils/paths.ts           # Safe DATA_DIR resolution across dev, Docker, and compiled binaries
│   ├── router.ts                # Hono REST API, SSE stream, and security middleware
│   ├── assets.ts                # Disk and embedded-binary static file server
│   ├── cli.ts                   # Admin terminal CLI (bun run cli)
│   ├── index.ts                 # Unified Bun.serve daemon + Vercel Hono entrypoint
│   ├── openapi.ts               # OpenAPI 3.1 schema generator
│   ├── runtime.ts               # Service wiring factory
│   └── types.ts                 # Shared TypeScript interfaces
├── tests/                       # Automated bun test suite
├── Dockerfile                   # Multi-stage oven/bun:1-alpine container with HEALTHCHECK
├── docker-compose.yml           # Persistent ./data:/app/data stack
├── ecosystem.config.cjs         # PM2 configuration for Bun
├── vercel.json                  # Vercel Bun 1.x Fluid Compute configuration
├── .env.example                 # Environment configuration template
└── package.json                 # Bun scripts and dependencies
```

---

## Quickstart

### Upgrading from Legacy v1.0?
Stop and back up your v1.0 Node/PM2/systemd/Docker installation first so every existing API key transfers automatically into v2.0:
```bash
./scripts/decommission-v1.sh
```
See the full decommissioning walkthrough in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#decommissioning-legacy-v10-systems).

### 1. Run Locally with Bun
```bash
bun install
cp .env.example .env
bun start
```
Open `http://localhost:1718` in your browser. For hot reload during development, run `bun run dev`.

### 2. Run with Docker Compose (Recommended for Servers)
```bash
./scripts/docker-deploy.sh up
```
All keys, sessions, and settings persist in `./data/chand-shod.db` across container rebuilds and host reboots.

### 3. Deploy to Vercel Free Tier
```bash
./scripts/vercel-deploy.sh
```
Supports both **Free Upstash Redis** (full WebUI key management) and **Zero-DB Stateless Mode** (`ADMIN_PASSWORD`, `AUTH_SECRET`, `API_KEYS`).

### 4. Build Standalone Single-File Binaries
```bash
# Current OS binary
bun run scripts/build-binaries.ts --current

# Windows .exe (no Bun or Node required on target machine)
bun run build:exe

# All platforms (Windows x64, Linux x64/arm64, macOS arm64/x64)
bun run build:binaries
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for detailed instructions on Linux `systemd`, PM2, reverse proxies (Caddy/Nginx), and troubleshooting.

---

## Admin CLI (`bun run cli`)

Manage keys, reset passwords, or export backups directly from your terminal (or inside Docker via `./scripts/docker-deploy.sh cli <args>`):

```bash
bun run cli doctor                         # Verify storage persistence and configuration
bun run cli keys list                      # List active/revoked/env API keys
bun run cli keys create "Telegram Bot"     # Issue and persist a new API key
bun run cli keys revoke <key_id>           # Revoke an API key
bun run cli keys delete <key_id>           # Delete an API key
bun run cli password set "new-strong-pwd"  # Reset or change admin password
bun run cli backup export ./backup.json    # Export portable backup of hashed keys + config
bun run cli backup import ./backup.json    # Restore backup without changing bot keys
bun run cli scrape                         # Trigger a live TGJU fetch
```

---

## REST API Reference

All `/api/rates`, `/api/rates/:symbol`, and `/api/convert` endpoints accept authentication via:
1. Header: `X-API-Key: csk_...` (recommended)
2. Header: `Authorization: Bearer csk_...`
3. Query parameter: `?api_key=csk_...`
4. Active WebUI `chandshod_session` cookie

### `GET /api/rates`
Backward-compatible with v1.0 clients.

| Query Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `all` | boolean | `false` | Return all 73 catalog items regardless of toggles |
| `category` | string | `null` | Filter by comma-separated categories: `fiat`, `crypto`, `gold`, `coin` |
| `symbols` | string | `null` | Comma-separated symbols, e.g. `USD,EUR,BTC,GERAM18` |
| `format` | string | `full` | `full` (metadata objects) or `simple` (`{ SYMBOL: numericPrice }`) |
| `api_key` | string | `null` | Optional query-string API key |

Example `format=full` response:
```json
{
  "success": true,
  "stale": false,
  "unit": "toman",
  "updated_at_utc": "2026-12-29T00:15:00.000Z",
  "updated_at_tehran": "03:45:00",
  "count": 2,
  "rates": {
    "USD": {
      "code": "USD",
      "name": "دلار آمریکا",
      "name_en": "US Dollar",
      "category": "fiat",
      "subgroup": null,
      "unit": "toman",
      "toman": 82500,
      "rial": 825000,
      "usd": null,
      "change": 500,
      "change_percent": 0.61,
      "direction": "high",
      "high": 82900,
      "low": 81900,
      "market_time": "2026-12-29 03:44:00",
      "market_time_fa": "۰۳:۴۴",
      "market_time_en": "03:44"
    },
    "BTC": {
      "code": "BTC",
      "name": "بیت‌کوین",
      "name_en": "Bitcoin",
      "category": "crypto",
      "subgroup": null,
      "unit": "toman",
      "toman": 7837500000,
      "rial": 78375000000,
      "usd": 95000,
      "change": 45000000,
      "change_percent": 0.58,
      "direction": "high",
      "high": 7900000000,
      "low": 7750000000,
      "market_time": "2026-12-29 03:44:00",
      "market_time_fa": "۰۳:۴۴",
      "market_time_en": "03:44"
    }
  }
}
```

### `GET /api/rates/:symbol`
Returns the single rate object for any symbol (e.g., `GET /api/rates/GERAM18`).

### `GET /api/convert?from=USD&to=TOMAN&amount=100`
Converts an amount between `TOMAN` (`IRT`), `RIAL` (`IRR`), `USD`, and any of the 73 supported fiat, crypto, gold, or coin symbols.

### `GET /api/health`
Public liveness and storage persistence endpoint used by Docker `HEALTHCHECK` and uptime monitors:
```json
{
  "ok": true,
  "status": "healthy",
  "version": "2.0.0",
  "runtime": "daemon",
  "storage": "sqlite",
  "persistent": true,
  "stale": false,
  "ratesCount": 73,
  "lastFetchedAtUtc": "2026-12-29T00:15:00.000Z",
  "uptimeSeconds": 120
}
```

### `GET /api/openapi.json`
Returns the OpenAPI 3.1 specification for every public and authenticated endpoint.

### Authenticated Control & Backup Endpoints (WebUI Session)
- `GET /api/items`, `GET /api/config`, `POST /api/config`, `POST /api/scrape`, `GET /api/status`
- `GET /api/auth/status`, `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/change-password`
- `GET /api/auth/keys`, `POST /api/auth/keys`, `POST /api/auth/keys/:id/revoke`, `DELETE /api/auth/keys/:id`
- `GET /api/admin/backup`, `POST /api/admin/restore`
- `GET /api/logs`, `POST /api/logs/clear`, `GET /api/logs/stream` (SSE)

---

## Integration Samples

### cURL
```bash
curl -s -H "X-API-Key: csk_your_api_key" \
  "http://localhost:1718/api/rates?symbols=USD,USDT,BTC,GERAM18&format=simple"
```

### Python
```python
import requests

headers = {"X-API-Key": "csk_your_api_key"}
res = requests.get(
    "http://localhost:1718/api/convert",
    params={"from": "USD", "to": "TOMAN", "amount": 100},
    headers=headers,
    timeout=10,
)
print(res.json())
```

### Bun / TypeScript
```ts
const res = await fetch('http://localhost:1718/api/rates?category=coin', {
  headers: { 'X-API-Key': 'csk_your_api_key' },
});
console.log(await res.json());
```

---

## Testing
```bash
bun test
bun run typecheck
```

## Credits & License
- **Built by:** Genie ([@actually-genius](https://github.com/actually-genius)) & [@itsarian](https://github.com/itsarian)
- **Special thanks to:** V0R3X ([@V0R3X](https://t.me/V0R3X))

Licensed under the MIT License.
