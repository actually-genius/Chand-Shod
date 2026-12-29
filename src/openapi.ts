import { ALLOWED_TGJU_URLS, MASTER_ITEMS } from './catalog/items.ts';

export function buildOpenApiSpec(serverUrl = 'http://localhost:1718') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Chand Shod? Financial Rates & Crypto API',
      version: '2.0.0',
      description:
        'Real-time Iranian FX, cryptocurrency, gold, and coin rates engine sourced from TGJU with API key authentication, asset conversion, and backup portability.',
    },
    servers: [{ url: serverUrl }],
    components: {
      securitySchemes: {
        ApiKeyHeader: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
        },
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
        },
        ApiKeyQuery: {
          type: 'apiKey',
          in: 'query',
          name: 'api_key',
        },
        SessionCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'chandshod_session',
        },
      },
    },
    paths: {
      '/api/health': {
        get: {
          summary: 'Public service health and persistence status',
          responses: { '200': { description: 'Service is healthy' } },
        },
      },
      '/api/rates': {
        get: {
          summary: 'Retrieve live market rates',
          security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }, { ApiKeyQuery: [] }, { SessionCookie: [] }],
          parameters: [
            { name: 'all', in: 'query', schema: { type: 'boolean' }, description: `Include all ${MASTER_ITEMS.length} catalog items` },
            { name: 'category', in: 'query', schema: { type: 'string' }, description: 'Comma-separated: fiat, crypto, gold, coin' },
            { name: 'symbols', in: 'query', schema: { type: 'string' }, description: 'Comma-separated symbols (e.g. USD,BTC,GERAM18)' },
            { name: 'format', in: 'query', schema: { type: 'string', enum: ['full', 'simple'] } },
          ],
          responses: {
            '200': { description: 'Rates payload' },
            '401': { description: 'Missing or invalid API key' },
            '429': { description: 'Rate limit exceeded' },
          },
        },
      },
      '/api/rates/{symbol}': {
        get: {
          summary: 'Retrieve rate details for a single symbol',
          security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }, { ApiKeyQuery: [] }, { SessionCookie: [] }],
          parameters: [{ name: 'symbol', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Single asset rate' },
            '404': { description: 'Symbol not found' },
          },
        },
      },
      '/api/convert': {
        get: {
          summary: 'Convert an amount between any two supported assets or TOMAN/RIAL/USD',
          security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }, { ApiKeyQuery: [] }, { SessionCookie: [] }],
          parameters: [
            { name: 'from', in: 'query', required: true, schema: { type: 'string', example: 'USD' } },
            { name: 'to', in: 'query', required: true, schema: { type: 'string', example: 'TOMAN' } },
            { name: 'amount', in: 'query', schema: { type: 'number', default: 1 } },
          ],
          responses: { '200': { description: 'Converted amount and exchange ratio' } },
        },
      },
      '/api/items': {
        get: {
          summary: 'List all supported assets and their API enabled state',
          security: [{ SessionCookie: [] }],
          responses: { '200': { description: 'Catalog list' } },
        },
      },
      '/api/config': {
        get: {
          summary: 'Get scraper and item toggle configuration',
          security: [{ SessionCookie: [] }],
          responses: { '200': { description: 'Configuration object' } },
        },
        post: {
          summary: 'Update toggles, scrape interval, autoScrape, or official TGJU node URL',
          security: [{ SessionCookie: [] }],
          requestBody: {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    itemCode: { type: 'string' },
                    enabled: { type: 'boolean' },
                    enabledItems: { type: 'object' },
                    action: { type: 'string', enum: ['toggle_category'] },
                    category: { type: 'string', enum: ['all', 'fiat', 'crypto', 'gold', 'coin'] },
                    scrapeIntervalSeconds: { type: 'integer', minimum: 5, maximum: 3600 },
                    autoScrape: { type: 'boolean' },
                    tgjuUrl: { type: 'string', enum: [...ALLOWED_TGJU_URLS] },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Updated configuration' } },
        },
      },
      '/api/scrape': {
        post: {
          summary: 'Trigger an immediate TGJU scrape',
          security: [{ SessionCookie: [] }],
          responses: { '200': { description: 'Scrape completed' } },
        },
      },
      '/api/status': {
        get: {
          summary: 'Detailed scraper, runtime, and storage status',
          security: [{ SessionCookie: [] }],
          responses: { '200': { description: 'Status payload' } },
        },
      },
      '/api/auth/status': { get: { summary: 'Check current WebUI session status', responses: { '200': { description: 'Auth status' } } } },
      '/api/auth/login': { post: { summary: 'Sign in with admin password', responses: { '200': { description: 'Session created' }, '429': { description: 'Locked out after failed attempts' } } } },
      '/api/auth/logout': { post: { summary: 'Sign out and revoke current session', responses: { '200': { description: 'Signed out' } } } },
      '/api/auth/change-password': { post: { summary: 'Change admin password', security: [{ SessionCookie: [] }], responses: { '200': { description: 'Password changed' } } } },
      '/api/auth/keys': {
        get: { summary: 'List API keys', security: [{ SessionCookie: [] }], responses: { '200': { description: 'API key list' } } },
        post: { summary: 'Issue a new API key', security: [{ SessionCookie: [] }], responses: { '200': { description: 'Newly issued key' } } },
      },
      '/api/auth/keys/{id}/revoke': {
        post: { summary: 'Revoke an API key', security: [{ SessionCookie: [] }], responses: { '200': { description: 'Key revoked' } } },
      },
      '/api/auth/keys/{id}': {
        delete: { summary: 'Delete an API key', security: [{ SessionCookie: [] }], responses: { '200': { description: 'Key deleted' } } },
      },
      '/api/admin/backup': {
        get: { summary: 'Export portable JSON backup of hashed keys, password hash, and config', security: [{ SessionCookie: [] }], responses: { '200': { description: 'Backup JSON bundle' } } },
      },
      '/api/admin/restore': {
        post: { summary: 'Import portable JSON backup bundle without regenerating bot keys', security: [{ SessionCookie: [] }], responses: { '200': { description: 'Backup imported' } } },
      },
      '/api/logs': { get: { summary: 'Fetch recent log entries', security: [{ SessionCookie: [] }], responses: { '200': { description: 'Log entries' } } } },
      '/api/logs/clear': { post: { summary: 'Clear in-memory logs', security: [{ SessionCookie: [] }], responses: { '200': { description: 'Cleared' } } } },
      '/api/logs/stream': { get: { summary: 'Server-Sent Events stream for logs and rate updates', security: [{ SessionCookie: [] }], responses: { '200': { description: 'text/event-stream' } } } },
    },
  };
}
