<div align="center">
  <a href="https://chand-shod.vercel.app">
    <img src="public/favicon.svg" alt="Chand Shod logo" width="88" height="88" />
  </a>

  <h1>Chand Shod?</h1>

  <p>Live Iranian currency, crypto, gold, and coin prices, with a web app and REST API.</p>

  <p>
    <a href="https://chand-shod.vercel.app"><b>Live App</b></a>
    ·
    <a href="https://chand-shod.vercel.app/docs">API Reference</a>
    ·
    <a href="docs/DEPLOYMENT.md">Self-Hosting</a>
    ·
    <a href="README_FA.md">فارسی</a>
  </p>
</div>

<p align="center">
  <a href="https://chand-shod.vercel.app">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/preview-en-dark.png" />
      <source media="(prefers-color-scheme: light)" srcset="docs/assets/preview-en-light.png" />
      <img src="docs/assets/preview-en-dark.png" alt="Chand Shod market dashboard showing live median prices, 7-day chart, converter, and per-exchange rates" width="1024" height="576" />
    </picture>
  </a>
</p>

Chand Shod pulls live prices from Iranian exchanges, gold platforms, and global feeds, filters out outliers, and lands on a clean median price in Toman, Rial, or USD. Use [chand-shod.vercel.app](https://chand-shod.vercel.app) for charts, exchange spreads, and coin bubbles, embed the live price bar on your site, or wire the API into a bot.

## Quickstart

Run with [Docker Compose](https://docs.docker.com/compose/):

```bash
git clone https://github.com/actually-genius/Chand-Shod.git
cd Chand-Shod
./scripts/docker-deploy.sh up
```

Or run from source with [Bun](https://bun.sh):

```bash
bun install
cp .env.example .env
bun start
```

Open `http://localhost:1718` for the web app or `http://localhost:1718/docs` for the interactive API playground.

For Vercel, Linux VPS (`systemd` and PM2), standalone binaries, CLI key management, and environment configuration, see the [Deployment Guide](docs/DEPLOYMENT.md) and [`.env.example`](.env.example).

## API & embed

Fetch live prices and conversions over REST, or stream updates over Server-Sent Events:

```bash
curl -s -H "X-API-Key: csk_your_key" \
  "https://chand-shod.vercel.app/api/rates?symbols=USD,USDT,GERAM18,SEKEE&format=simple"
```

Embed a live price bar in any webpage:

```html
<iframe
  src="https://chand-shod.vercel.app/embed?symbols=USD,USDT,BTC,GERAM18,SEKEE"
  width="100%"
  height="76"
  title="Chand Shod live price bar"
  style="border:0"
></iframe>
```

Browse all endpoints, parameters, and live test requests in the [API Reference](https://chand-shod.vercel.app/docs).

## Development

```bash
bun run dev        # Start API and scraper server (:1718)
bun run dev:web    # Start frontend dev server (:5173)
bun test           # Run test suite
bun run typecheck  # Run TypeScript checks
```

## License

[MIT](LICENSE) © Genie ([@actually-genius](https://github.com/actually-genius)) and [@itsarian](https://github.com/itsarian), with thanks to V0R3X ([@V0R3X](https://t.me/V0R3X)).
