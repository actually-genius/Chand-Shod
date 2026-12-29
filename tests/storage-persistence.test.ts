import { afterEach, describe, expect, test } from 'bun:test';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRuntime } from '../src/runtime.ts';
import { EnvStatelessStorageAdapter, SqliteStorageAdapter, UpstashRedisStorageAdapter } from '../src/storage/index.ts';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('SQLite persistence across simulated system restarts', () => {
  test('retains API keys, usage counts, custom password, sessions, and toggles after full restart', async () => {
    const dataDir = makeTempDir('chandshod-restart-');

    const rt1 = await createRuntime({ driver: 'sqlite', dataDir });
    await rt1.authService.changePassword('admin', 'SuperSecret#2026');
    const issued = await rt1.authService.generateApiKey('Telegram Production Bot');
    const sessionToken = await rt1.authService.createSession();
    await rt1.configService.setItemEnabled('GERAM24', false);
    await rt1.configService.setScrapeInterval(30);

    const verifiedBefore = await rt1.authService.verifyApiKey(issued.rawKey);
    expect(verifiedBefore).not.toBeNull();
    expect(verifiedBefore?.useCount).toBe(1);
    await rt1.close();

    // Re-open completely fresh runtime on same DATA_DIR to simulate full reboot.
    const rt2 = await createRuntime({ driver: 'sqlite', dataDir });
    expect(await rt2.authService.verifyPassword('SuperSecret#2026')).toBe(true);
    expect(await rt2.authService.verifyPassword('admin')).toBe(false);
    expect(rt2.authService.isDefaultPassword()).toBe(false);

    expect(await rt2.authService.isValidSession(sessionToken)).toBe(true);

    const verifiedAfter = await rt2.authService.verifyApiKey(issued.rawKey);
    expect(verifiedAfter).not.toBeNull();
    expect(verifiedAfter?.id).toBe(issued.id);
    expect(verifiedAfter?.useCount).toBe(2);

    const cfgAfter = rt2.configService.getConfig();
    expect(cfgAfter.scrapeIntervalSeconds).toBe(30);
    expect(cfgAfter.enabledItems.GERAM24).toBe(false);

    await rt2.close();
  });

  test('auto-migrates legacy v1.0 auth.json and config.json without losing existing keys', async () => {
    const dataDir = makeTempDir('chandshod-v1-migrate-');
    const legacyRawKey = `csk_${crypto.randomBytes(24).toString('hex')}`;
    const legacyKeyHash = crypto.createHash('sha256').update(legacyRawKey).digest('hex');
    const salt = crypto.randomBytes(16).toString('hex');
    const pwdHash = crypto.scryptSync('LegacyPass!99', salt, 64).toString('hex');

    fs.writeFileSync(
      path.join(dataDir, 'auth.json'),
      JSON.stringify({
        version: 1,
        password: { hash: pwdHash, salt, algorithm: 'scrypt', isDefault: false, updatedAt: '2026-01-01T00:00:00.000Z' },
        apiKeys: [
          {
            id: 'key_legacy_01',
            name: 'Legacy v1 Bot',
            prefix: `${legacyRawKey.slice(0, 8)}...${legacyRawKey.slice(-4)}`,
            keyHash: legacyKeyHash,
            status: 'active',
            createdAt: '2026-01-01T00:00:00.000Z',
            lastUsedAt: null,
            useCount: 42,
          },
        ],
      }),
    );

    fs.writeFileSync(
      path.join(dataDir, 'config.json'),
      JSON.stringify({
        scrapeIntervalSeconds: 45,
        autoScrape: false,
        tgjuUrl: 'https://call2.tgju.org/ajax.json',
        enabledItems: { USD: true, EUR: false },
      }),
    );

    const rt = await createRuntime({ driver: 'sqlite', dataDir });
    expect(await rt.authService.verifyPassword('LegacyPass!99')).toBe(true);
    const verified = await rt.authService.verifyApiKey(legacyRawKey);
    expect(verified).not.toBeNull();
    expect(verified?.name).toBe('Legacy v1 Bot');
    expect(verified?.useCount).toBe(43);

    expect(rt.configService.getConfig().scrapeIntervalSeconds).toBe(45);
    expect(rt.configService.getConfig().tgjuUrl).toBe('https://call2.tgju.org/ajax.json');
    expect(rt.configService.getConfig().enabledItems.EUR).toBe(false);

    // Original v1 files are preserved as .migrated.bak
    expect(fs.existsSync(path.join(dataDir, 'auth.json.migrated.bak'))).toBe(true);
    expect(fs.existsSync(path.join(dataDir, 'config.json.migrated.bak'))).toBe(true);
    await rt.close();
  });

  test('portable backup export/import moves hashed keys to a fresh host without regenerating secrets', async () => {
    const dirA = makeTempDir('chandshod-host-a-');
    const dirB = makeTempDir('chandshod-host-b-');

    const hostA = await createRuntime({ driver: 'sqlite', dataDir: dirA });
    const key = await hostA.authService.generateApiKey('Cross-Host Bot');
    await hostA.configService.setItemEnabled('BTC', false);
    const bundle = await hostA.authService.exportBackup();
    await hostA.close();

    const hostB = await createRuntime({ driver: 'sqlite', dataDir: dirB });
    const imported = await hostB.authService.importBackup(bundle);
    await hostB.configService.reload();

    expect(imported.importedKeys).toBe(1);
    const verifiedOnB = await hostB.authService.verifyApiKey(key.rawKey);
    expect(verifiedOnB).not.toBeNull();
    expect(verifiedOnB?.name).toBe('Cross-Host Bot');
    expect(hostB.configService.getConfig().enabledItems.BTC).toBe(false);
    await hostB.close();
  });
});

describe('Vercel storage adapters (Env Stateless & Upstash Redis REST)', () => {
  test('EnvStatelessStorageAdapter signs stateless HMAC sessions valid across fresh instances', async () => {
    const prevSecret = process.env.AUTH_SECRET;
    const prevKeys = process.env.API_KEYS;
    process.env.AUTH_SECRET = 'test-stateless-secret-hex-value';
    process.env.API_KEYS = 'csk_static_vercel_free_tier_key_1234567890';

    try {
      const rt1 = await createRuntime({ storage: new EnvStatelessStorageAdapter() });
      const token = await rt1.authService.createSession();
      expect(token.startsWith('sh2.')).toBe(true);

      // Fresh serverless cold-start instance verifies the same cookie without shared DB.
      const rt2 = await createRuntime({ storage: new EnvStatelessStorageAdapter() });
      expect(await rt2.authService.isValidSession(token)).toBe(true);

      const envKey = await rt2.authService.verifyApiKey('csk_static_vercel_free_tier_key_1234567890');
      expect(envKey).not.toBeNull();
      expect(envKey?.source).toBe('env');

      await expect(rt2.authService.generateApiKey('ShouldFail')).rejects.toThrow(/Upstash Redis/);
    } finally {
      if (prevSecret === undefined) delete process.env.AUTH_SECRET;
      else process.env.AUTH_SECRET = prevSecret;
      if (prevKeys === undefined) delete process.env.API_KEYS;
      else process.env.API_KEYS = prevKeys;
    }
  });

  test('UpstashRedisStorageAdapter persists keys, sessions, and usage via REST commands', async () => {
    const kv = new Map<string, string>();
    const hashes = new Map<string, Map<string, string>>();

    const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      const cmd = JSON.parse(String(init?.body || '[]')) as (string | number)[];
      const op = String(cmd[0]).toUpperCase();
      let result: unknown = 'OK';

      if (op === 'PING') result = 'PONG';
      else if (op === 'SET') kv.set(String(cmd[1]), String(cmd[2]));
      else if (op === 'GET') result = kv.get(String(cmd[1])) ?? null;
      else if (op === 'DEL') result = kv.delete(String(cmd[1])) ? 1 : 0;
      else if (op === 'HSET') {
        const h = hashes.get(String(cmd[1])) ?? new Map<string, string>();
        h.set(String(cmd[2]), String(cmd[3]));
        hashes.set(String(cmd[1]), h);
        result = 1;
      } else if (op === 'HGET') {
        result = hashes.get(String(cmd[1]))?.get(String(cmd[2])) ?? null;
      } else if (op === 'HDEL') {
        result = hashes.get(String(cmd[1]))?.delete(String(cmd[2])) ? 1 : 0;
      } else if (op === 'HGETALL') {
        const h = hashes.get(String(cmd[1]));
        result = h ? Object.fromEntries(h.entries()) : {};
      }

      return new Response(JSON.stringify({ result }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const adapter = new UpstashRedisStorageAdapter({
      restUrl: 'https://demo-free.upstash.io',
      restToken: 'test-token',
      fetchImpl: mockFetch,
    });

    const rt = await createRuntime({ storage: adapter });
    const issued = await rt.authService.generateApiKey('Vercel Bot');
    const session = await rt.authService.createSession();

    expect(await rt.authService.isValidSession(session)).toBe(true);
    const hit = await rt.authService.verifyApiKey(issued.rawKey);
    expect(hit?.useCount).toBe(1);
    const list = await rt.authService.listApiKeys();
    expect(list.some((k) => k.id === issued.id)).toBe(true);
  });
});

describe('SqliteStorageAdapter metadata check', () => {
  test('reports persistent and writable metadata', async () => {
    const dir = makeTempDir('chandshod-meta-');
    const adapter = new SqliteStorageAdapter(dir);
    await adapter.init();
    expect(adapter.meta.driver).toBe('sqlite');
    expect(adapter.meta.persistent).toBe(true);
    expect(adapter.meta.writable).toBe(true);
    await adapter.close();
  });
});
