import { MASTER_ITEMS } from './catalog/items';

export function buildOpenApiSpec(serverUrl = 'http://localhost:1718') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Chand Shod? Market Rates API',
      version: '3.0.0',
      description:
        'Live Iranian and global currency, crypto, gold, and coin prices aggregated from 25 public feeds using outlier-filtered medians. Includes exchange spreads, historical candles, coin bubble values, and a Server-Sent Events stream.',
    },
    servers: [{ url: serverUrl }],
    tags: [
      { name: 'Rates', description: 'Median prices and individual source quotes' },
      { name: 'Spreads & Sources', description: 'Exchange price spreads and source uptime' },
      { name: 'History & Conversion', description: 'Historical candles and asset conversion' },
      { name: 'Live Stream', description: 'Server-Sent Events push updates' },
      { name: 'Health', description: 'Public status check' },
    ],
    components: {
      securitySchemes: {
        ApiKeyHeader: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
          description: 'Recommended. Create a key in /admin and send X-API-Key: csk_...',
        },
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Send Authorization: Bearer csk_...',
        },
        ApiKeyQuery: {
          type: 'apiKey',
          in: 'query',
          name: 'api_key',
          description: 'Query fallback for EventSource or webhooks (?api_key=csk_...)',
        },
      },
      schemas: {
        SourceQuote: {
          type: 'object',
          properties: {
            sourceId: { type: 'string', example: 'nobitex' },
            sourceName: { type: 'string', example: 'Nobitex' },
            sourceNameFa: { type: 'string', example: 'نوبیتکس' },
            category: { type: 'string', enum: ['crypto_exchange', 'gold_platform', 'iran_market', 'global_api'] },
            toman: { type: 'number', nullable: true, example: 85080 },
            buyToman: { type: 'number', nullable: true },
            sellToman: { type: 'number', nullable: true },
            usd: { type: 'number', nullable: true, example: 1.0 },
            deviationPercent: { type: 'number', example: -0.04 },
            isOutlier: { type: 'boolean', example: false },
            latencyMs: { type: 'integer', example: 42 },
          },
        },
        ParsedRate: {
          type: 'object',
          properties: {
            code: { type: 'string', example: 'USDT' },
            name: { type: 'string', example: 'تتر' },
            name_en: { type: 'string', example: 'Tether USDT' },
            category: { type: 'string', enum: ['fiat', 'crypto', 'gold', 'coin'] },
            unit: { type: 'string', enum: ['toman', 'usd'] },
            toman: { type: 'number', nullable: true, example: 85110 },
            rial: { type: 'number', nullable: true, example: 851100 },
            usd: { type: 'number', nullable: true, example: 1.0 },
            change_percent: { type: 'number', example: 1.24 },
            sources_count: { type: 'integer', example: 12 },
            spread_percent: { type: 'number', example: 0.41 },
            min_toman: { type: 'number', nullable: true, example: 84940 },
            max_toman: { type: 'number', nullable: true, example: 85290 },
          },
        },
      },
    },
    paths: {
      '/api/health': {
        get: {
          tags: ['Health'],
          summary: 'Check service health',
          description: 'Public status check returning storage driver, active source count, and cache age.',
          responses: {
            '200': { description: 'Service status' },
          },
        },
      },
      '/api/rates': {
        get: {
          tags: ['Rates'],
          summary: 'Get live median prices',
          description:
            'Returns median rates across active sources after dropping outliers. Compatible with v2.0 clients.',
          security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }, { ApiKeyQuery: [] }],
          parameters: [
            {
              name: 'all',
              in: 'query',
              schema: { type: 'boolean' },
              description: `Return all ${MASTER_ITEMS.length} assets instead of only admin-enabled defaults`,
            },
            {
              name: 'category',
              in: 'query',
              schema: { type: 'string' },
              description: 'Comma-separated filter: fiat, crypto, gold, coin',
            },
            {
              name: 'symbols',
              in: 'query',
              schema: { type: 'string', example: 'USD,USDT,BTC,GERAM18,SEKEE' },
              description: 'Comma-separated asset codes',
            },
            {
              name: 'format',
              in: 'query',
              schema: { type: 'string', enum: ['full', 'simple'], default: 'full' },
              description: 'Pass simple for a flat { CODE: price } map',
            },
            {
              name: 'include_sources',
              in: 'query',
              schema: { type: 'boolean', default: false },
              description: 'Include individual source quotes inside each asset',
            },
            {
              name: 'source',
              in: 'query',
              schema: { type: 'string', example: 'nobitex' },
              description: 'Filter quotes to one source ID',
            },
          ],
          'x-codeSamples': [
            {
              lang: 'Shell',
              label: 'cURL',
              source: `curl -s "${serverUrl}/api/rates?symbols=USD,USDT,GERAM18&include_sources=true" \\\n  -H "X-API-Key: csk_your_api_key"`,
            },
            {
              lang: 'JavaScript',
              label: 'TypeScript (Bun)',
              source: `const res = await fetch("${serverUrl}/api/rates?symbols=USD,USDT,BTC", {\n  headers: { "X-API-Key": process.env.CHANDSHOD_API_KEY! }\n});\nconst data = await res.json();\nconsole.log(data.rates.USD.toman);`,
            },
            {
              lang: 'Python',
              label: 'Python',
              source: `import requests\n\nres = requests.get(\n    "${serverUrl}/api/rates",\n    params={"symbols": "USD,USDT,GERAM18", "format": "simple"},\n    headers={"X-API-Key": "csk_your_api_key"},\n    timeout=10,\n)\nprint(res.json()["rates"])`,
            },
          ],
          responses: {
            '200': { description: 'Current market rates' },
            '401': { description: 'Missing, expired, or invalid API key' },
            '429': { description: 'Rate limit exceeded' },
          },
        },
      },
      '/api/rates/{symbol}': {
        get: {
          tags: ['Rates'],
          summary: 'Get one asset with source quotes and coin bubble',
          security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }, { ApiKeyQuery: [] }],
          parameters: [
            {
              name: 'symbol',
              in: 'path',
              required: true,
              schema: { type: 'string', example: 'USDT' },
            },
          ],
          responses: {
            '200': { description: 'Asset price, source quotes, and coin bubble if applicable' },
            '404': { description: 'Unknown symbol' },
          },
        },
      },
      '/api/sources': {
        get: {
          tags: ['Spreads & Sources'],
          summary: 'Check all 25 price sources',
          security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }, { ApiKeyQuery: [] }],
          responses: {
            '200': { description: 'Status, latency, and pair count for each source' },
          },
        },
      },
      '/api/arbitrage': {
        get: {
          tags: ['Spreads & Sources'],
          summary: 'List price spreads across exchanges',
          description: 'Ranks the lowest buy and highest sell price per asset. Requires allowArbitrage on your API key.',
          security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }, { ApiKeyQuery: [] }],
          parameters: [
            {
              name: 'category',
              in: 'query',
              schema: { type: 'string', enum: ['fiat', 'crypto', 'gold', 'coin'] },
              description: 'Optional category filter',
            },
            {
              name: 'min_spread',
              in: 'query',
              schema: { type: 'number', example: 0.2 },
              description: 'Minimum spread percentage',
            },
          ],
          responses: {
            '200': { description: 'Sorted list of exchange spreads' },
            '403': { description: 'API key does not allow arbitrage access' },
          },
        },
      },
      '/api/history/{symbol}': {
        get: {
          tags: ['History & Conversion'],
          summary: 'Get historical candles',
          description: 'Fetches and caches upstream chart series from Nobitex UDF, TGJU, CoinGecko, or Frankfurter.',
          security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }, { ApiKeyQuery: [] }],
          parameters: [
            { name: 'symbol', in: 'path', required: true, schema: { type: 'string', example: 'USDT' } },
            {
              name: 'range',
              in: 'query',
              schema: { type: 'string', enum: ['24H', '7D', '1M', '6M', '1Y', 'ALL'], default: '7D' },
            },
            {
              name: 'source',
              in: 'query',
              schema: { type: 'string', enum: ['auto', 'nobitex', 'tgju', 'coingecko', 'frankfurter'], default: 'auto' },
              description: 'Optional upstream chart provider',
            },
          ],
          responses: {
            '200': { description: 'Candle array sorted by Unix timestamp in seconds' },
          },
        },
      },
      '/api/convert': {
        get: {
          tags: ['History & Conversion'],
          summary: 'Convert between two assets',
          security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }, { ApiKeyQuery: [] }],
          parameters: [
            { name: 'from', in: 'query', required: true, schema: { type: 'string', example: 'USD' } },
            { name: 'to', in: 'query', required: true, schema: { type: 'string', example: 'TOMAN' } },
            { name: 'amount', in: 'query', schema: { type: 'number', default: 1, example: 100 } },
          ],
          responses: {
            '200': { description: 'Converted amount and rate' },
            '400': { description: 'Invalid amount or unknown symbol' },
          },
        },
      },
      '/api/stream': {
        get: {
          tags: ['Live Stream'],
          summary: 'Stream live price updates (SSE)',
          description:
            'Sends "connected", "rates_updated", and "ping" events each time prices refresh. Requires allowStream on your API key.',
          security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }, { ApiKeyQuery: [] }],
          'x-codeSamples': [
            {
              lang: 'Shell',
              label: 'cURL (SSE)',
              source: `curl -N "${serverUrl}/api/stream" -H "X-API-Key: csk_your_api_key"`,
            },
            {
              lang: 'JavaScript',
              label: 'EventSource (Browser/Bun)',
              source: `const es = new EventSource("${serverUrl}/api/stream?api_key=csk_your_api_key");\nes.addEventListener("rates_updated", (e) => {\n  const payload = JSON.parse(e.data);\n  console.log("USD:", payload.rates.USD?.toman);\n});`,
            },
          ],
          responses: {
            '200': { description: 'text/event-stream price feed' },
            '403': { description: 'API key does not allow SSE streaming' },
          },
        },
      },
    },
  };
}
