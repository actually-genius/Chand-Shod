# Chand Shod? v2.0 Deployment & Upgrade Guide

This guide covers every supported deployment method for Chand Shod? v2.0, helper scripts, cross-host API key migration, and **decommissioning already-running legacy v1.0 systems without losing API keys**.

- Persian version: [DEPLOYMENT_FA.md](DEPLOYMENT_FA.md)

---

## Decommissioning Legacy v1.0 Systems

Because v2.0 replaces Node.js + Express with **Bun + Hono + SQLite (`data/chand-shod.db`)** and changes service names (`tgju-scraper` -> `chand-shod`), decommission any running v1.0 instance before starting v2.0 so port `1718` is free and existing API keys migrate cleanly.

### Option A: Automated Decommission Scripts (Recommended)

Run the helper script from the project root. It automatically backs up `data/auth.json`, `data/config.json`, and `data/latest-rates.json` (including extracting them from unmounted v1.0 Docker containers!), stages them in `./data/` for automatic SQLite import, and stops/removes old v1.0 services after confirmation:

- **Linux / macOS:**
  ```bash
  ./scripts/decommission-v1.sh
  # Non-interactive (auto-confirm):
  ./scripts/decommission-v1.sh --yes
  ```
- **Windows (PowerShell):**
  ```powershell
  .\scripts\decommission-v1.ps1
  # Non-interactive:
  .\scripts\decommission-v1.ps1 -Yes
  ```

### Option B: Manual Decommission Steps by v1.0 Deployment Type

#### Step 0: Back up v1.0 credentials first (Mandatory)
```bash
mkdir -p backups/v1-manual
cp -p data/auth.json data/config.json backups/v1-manual/ 2>/dev/null || true
```
Keep `data/auth.json` and `data/config.json` inside `./data/` when starting v2.0 locally or in Docker. On first boot, v2.0 imports all password hashes, API keys, and item toggles into `data/chand-shod.db` and renames the legacy files to `*.migrated.bak`.

#### 1. Legacy PM2 Daemon (`tgju-scraper` on Node.js)
```bash
pm2 stop tgju-scraper
pm2 delete tgju-scraper
pm2 save --force
# Optional if switching away from PM2 to systemd or Docker:
# pm2 unstartup
```

#### 2. Legacy `systemd` Service (`tgju-scraper.service`)
```bash
sudo systemctl stop tgju-scraper.service
sudo systemctl disable tgju-scraper.service
sudo rm -f /etc/systemd/system/tgju-scraper.service
sudo systemctl daemon-reload
```

#### 3. Legacy Node 20 Docker Container (`chandshod` or `chandshod-app`)
If your old container did not mount `./data:/app/data`, extract its keys before deleting it:
```bash
docker cp chandshod:/app/data/auth.json ./data/auth.json 2>/dev/null || true
docker cp chandshod:/app/data/config.json ./data/config.json 2>/dev/null || true
docker stop chandshod chandshod-app 2>/dev/null || true
docker rm chandshod chandshod-app 2>/dev/null || true
docker rmi chandshod 2>/dev/null || true
```

#### 4. Legacy Windows Standalone `.exe` (`dist/chand-shod.exe`) or Direct `node server.js`
```powershell
Get-Process -Name "chand-shod" -ErrorAction SilentlyContinue | Stop-Process -Force
# Remove any old Windows Startup shortcut or Task Scheduler entry pointing to dist\chand-shod.exe
```
Then remove legacy Node artifacts in the repo directory if upgrading in place:
```bash
rm -rf node_modules package-lock.json
```

#### 5. Post-Upgrade Verification Checklist
1. Confirm port `1718` is free (`lsof -i :1718` on Linux/macOS or `Get-NetTCPConnection -LocalPort 1718` on Windows).
2. Start v2.0 using one of the deployment methods below.
3. Verify `data/chand-shod.db` exists and `data/auth.json.migrated.bak` was created.
4. Run `bun run cli doctor` and verify your existing bot API keys appear under `Stored API keys` and respond with HTTP 200 on `GET /api/rates`.

---

## Method 1: Direct Run with Bun (Local / Dev / Simple Server)

### Prerequisites
Install [Bun](https://bun.sh):
- **macOS / Linux:** `curl -fsSL https://bun.sh/install | bash`
- **Windows PowerShell:** `powershell -c "irm bun.sh/install.ps1 | iex"`

### Start
```bash
cp .env.example .env
# Edit .env to set ADMIN_PASSWORD and AUTH_SECRET
./scripts/start.sh
```
On Windows PowerShell:
```powershell
Copy-Item .env.example .env
.\scripts\start.ps1
```

---

## Method 2: Docker & Docker Compose (Recommended for Self-Hosted Production)

The included [Dockerfile](../Dockerfile) builds a minimal `oven/bun:1-alpine` image running as non-root user `bun`, exposes port `1718`, mounts `/app/data`, and checks `/api/health`.

### Using the Helper Script
```bash
./scripts/docker-deploy.sh up          # Creates .env with random AUTH_SECRET, builds and starts
./scripts/docker-deploy.sh logs        # Tail container logs
./scripts/docker-deploy.sh update      # Pull latest git changes and recreate container safely
./scripts/docker-deploy.sh backup      # Export portable JSON backup to ./backups/
./scripts/docker-deploy.sh cli doctor  # Run Admin CLI inside the running container
./scripts/docker-deploy.sh down        # Stop container (keeps ./data intact)
```

### Manual Docker Compose Commands
```bash
cp .env.example .env
mkdir -p data
docker compose up -d --build
```
Because `docker-compose.yml` bind-mounts `./data:/app/data`, `data/chand-shod.db` (API keys, sessions, password hash, and toggles) persists across container updates, `docker compose down`, and full server reboots.

### Reverse Proxy with HTTPS (Caddy Example)
```caddyfile
rates.example.com {
    reverse_proxy 127.0.0.1:1718
}
```
When behind HTTPS, Chand Shod? detects `X-Forwarded-Proto: https` and automatically marks the `chandshod_session` cookie as `Secure`.

---

## Method 3: Vercel Free (Hobby) Tier

Chand Shod? v2.0 runs on Vercel Functions with **Bun 1.x** and **Fluid Compute** (`vercel.json`). Static WebUI assets in `public/` are served from Vercel's CDN, and `/api/*` routes directly through the exported Hono entrypoint (`src/index.ts`) using on-demand stale-while-revalidate caching.

### Guided Deployment Script
```bash
./scripts/vercel-deploy.sh
```

### Mode 3A: Full Stateful Mode on Vercel Free Tier (Upstash Redis)
Recommended if you want to create/revoke API keys, change passwords, and toggle symbols from the WebUI on Vercel:
1. Link your project: `vercel link`
2. Provision free Upstash Redis from Vercel Marketplace:
   ```bash
   vercel install upstash
   ```
   This automatically injects `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
3. Set `ADMIN_PASSWORD` and `AUTH_SECRET` in Vercel Environment Variables (`vercel env add ADMIN_PASSWORD production`).
4. Deploy:
   ```bash
   vercel deploy --prod
   ```
5. To import API keys from an existing local/Docker server, open **Settings -> Import Backup JSON** in the Vercel WebUI and upload the JSON file exported from `bun run cli backup export`.

### Mode 3B: Zero-DB Stateless Mode on Vercel Free Tier
Fastest possible setup with zero external database:
1. Push the repository to GitHub and import it in Vercel (or run `vercel deploy --prod`).
2. Add these Vercel Environment Variables:
   - `ADMIN_PASSWORD`: your dashboard password
   - `AUTH_SECRET`: random 64-char hex string (`openssl rand -hex 32`)
   - `API_KEYS`: comma-separated API keys, e.g. `csk_bot1_secret,csk_bot2_secret`
   - Optional `ENABLED_ITEMS`: comma-separated default symbols, e.g. `USD,EUR,USDT,BTC,GERAM18,SEKEE`
3. Deploy. Sessions remain valid across serverless cold starts via HMAC-SHA256 cookies, and `API_KEYS` authenticate all `/api/rates` callers.

> Note: On Vercel, background `setInterval` loops are disabled automatically. Instead, `/api/rates` refreshes TGJU rates on demand whenever cached data is older than `SCRAPE_INTERVAL_SECONDS` (default 60s).

---

## Method 4: Linux VPS 24/7 (`systemd` or `PM2`)

Run the interactive installer on Ubuntu, Debian, Rocky, or AlmaLinux:
```bash
./scripts/install-linux.sh
```
The script:
1. Installs Bun if not already installed.
2. Installs production dependencies (`bun install --frozen-lockfile --production`).
3. Creates `.env` with a generated `AUTH_SECRET` and creates `./data`.
4. Lets you install either:
   - **`systemd` service (`chand-shod.service`):** Enabled on boot, restarts automatically on crash, explicitly pins `DATA_DIR` to `<repo>/data`.
   - **`PM2` (`ecosystem.config.cjs`):** Runs `src/index.ts` under the `bun` interpreter.

Useful `systemd` commands:
```bash
sudo systemctl status chand-shod
sudo journalctl -u chand-shod -f
sudo systemctl restart chand-shod
```

---

## Method 5: Standalone Single-File Binaries (Windows, Linux, macOS)

Compile Chand Shod? (including the Bun runtime, Hono backend, SQLite engine, and embedded `public/` WebUI assets) into a single standalone executable that runs without installing Bun or Node:

```bash
# Build for the current machine
bun run scripts/build-binaries.ts --current

# Build Windows .exe
bun run build:exe

# Build for a specific platform
bun run scripts/build-binaries.ts --target linux-x64
bun run scripts/build-binaries.ts --target linux-arm64
bun run scripts/build-binaries.ts --target darwin-arm64

# Build all platforms into dist/
bun run build:binaries
```

When running the compiled executable, Chand Shod? anchors its `data/chand-shod.db` directory directly alongside the executable path (`path.dirname(process.execPath)`), never `process.cwd()`. That guarantees scheduled tasks and startup shortcuts never lose API keys on system reboot. You can still override the directory anytime via `DATA_DIR`.

---

## Migrating API Keys Between Hosts Without Downtime

Because Chand Shod? stores salted password hashes and SHA-256 API key digests, you can move between bare-metal VPS, Docker, and Vercel (Upstash Redis) without re-issuing keys for your Telegram bots or microservices:

1. **Export on the old host:**
   - CLI: `bun run cli backup export ./chand-shod-backup.json` (or `./scripts/docker-deploy.sh backup`)
   - WebUI: **Settings -> Export Backup JSON**
2. **Import on the new host:**
   - CLI: `bun run cli backup import ./chand-shod-backup.json`
   - WebUI: **Settings -> Import Backup JSON**
3. Switch DNS or bot endpoint URLs. Every existing `csk_...` key continues working immediately.
