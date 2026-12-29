#!/usr/bin/env bun
import fs from 'node:fs';
import path from 'node:path';
import { createRuntime } from './runtime';

function printHelp() {
  console.log(`Chand Shod? v3.0 Admin CLI

Usage:
  bun run cli <command> [args]

Commands:
  keys list                   List all stored and env API keys
  keys create <name>          Generate and persist a new API key
  keys revoke <id>            Revoke an API key by ID
  keys delete <id>            Delete an API key by ID
  password set <new-password> Reset or change the WebUI admin password (min 6 chars)
  backup export [file]        Export portable JSON backup of keys, password hash, and config
  backup import <file>        Import backup JSON without changing existing bot API keys
  scrape                      Run a live TGJU fetch and save the snapshot
  doctor                      Verify storage persistence, key count, and TGJU connectivity
`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    printHelp();
    process.exit(0);
  }

  const runtime = await createRuntime();
  try {
    const [group, sub, value] = args;

    if (group === 'keys' && sub === 'list') {
      const keys = await runtime.authService.listApiKeys();
      if (keys.length === 0) {
        console.log('No API keys found.');
      } else {
        console.table(
          keys.map((k) => ({
            id: k.id,
            name: k.name,
            prefix: k.prefix,
            status: k.status,
            source: k.source || 'database',
            uses: k.useCount,
            lastUsedAt: k.lastUsedAt || 'Never',
          })),
        );
      }
      return;
    }

    if (group === 'keys' && sub === 'create') {
      const name = args.slice(2).join(' ').trim();
      if (!name) {
        console.error('Error: Provide a key name, e.g.: bun run cli keys create "Telegram Bot"');
        process.exit(1);
      }
      const issued = await runtime.authService.generateApiKey(name);
      console.log('API key created and persisted:');
      console.log(`  ID:     ${issued.id}`);
      console.log(`  Name:   ${issued.name}`);
      console.log(`  Prefix: ${issued.prefix}`);
      console.log(`  Secret: ${issued.rawKey}`);
      console.log('Store this secret now; only its SHA-256 hash is kept on disk.');
      return;
    }

    if (group === 'keys' && sub === 'revoke') {
      if (!value) {
        console.error('Error: Provide a key ID to revoke.');
        process.exit(1);
      }
      await runtime.authService.revokeApiKey(value);
      console.log(`Revoked API key: ${value}`);
      return;
    }

    if (group === 'keys' && sub === 'delete') {
      if (!value) {
        console.error('Error: Provide a key ID to delete.');
        process.exit(1);
      }
      await runtime.authService.deleteApiKey(value);
      console.log(`Deleted API key: ${value}`);
      return;
    }

    if (group === 'password' && sub === 'set') {
      if (!value) {
        console.error('Error: Provide the new password (minimum 6 characters).');
        process.exit(1);
      }
      await runtime.authService.setPasswordDirect(value);
      console.log('Administrator password updated successfully.');
      return;
    }

    if (group === 'backup' && sub === 'export') {
      const bundle = await runtime.authService.exportBackup();
      const target =
        value || path.resolve(process.cwd(), `chand-shod-backup-${new Date().toISOString().slice(0, 10)}.json`);
      fs.writeFileSync(target, JSON.stringify(bundle, null, 2), 'utf-8');
      console.log(`Backup exported to ${target} (${bundle.apiKeys.length} API keys).`);
      return;
    }

    if (group === 'backup' && sub === 'import') {
      if (!value) {
        console.error('Error: Provide a backup JSON file path to import.');
        process.exit(1);
      }
      const raw = JSON.parse(fs.readFileSync(path.resolve(value), 'utf-8'));
      const res = await runtime.authService.importBackup(raw);
      console.log(`Backup imported cleanly (${res.importedKeys} API keys restored).`);
      return;
    }

    if (group === 'scrape') {
      const rates = await runtime.scraperService.fetch();
      console.log(`Scraped ${Object.keys(rates).length} items (stale=${runtime.scraperService.isStale()}).`);
      return;
    }

    if (group === 'doctor') {
      const keys = await runtime.authService.listApiKeys();
      const status = runtime.scraperService.getStatus();
      console.log('Chand Shod? v3.0 Doctor Report');
      console.log(`  Bun version:       ${Bun.version}`);
      console.log(`  Storage driver:    ${runtime.storage.meta.driver}`);
      console.log(`  Persistent:        ${runtime.storage.meta.persistent}`);
      console.log(`  Storage location:  ${runtime.storage.meta.location}`);
      console.log(`  Default password:  ${runtime.authService.isDefaultPassword() ? 'YES (change recommended)' : 'No'}`);
      console.log(`  Stored API keys:   ${keys.length}`);
      console.log(`  Catalog assets:    ${status.catalogCount}`);
      console.log(`  Price sources:     ${status.sourcesHealthy}/${status.sourcesTotal}`);
      console.log(`  Cached rates:      ${status.totalRatesCount}`);
      console.log(`  TGJU node URL:     ${status.tgjuUrl}`);
      return;
    }

    console.error(`Unknown command: ${args.join(' ')}`);
    printHelp();
    process.exit(1);
  } finally {
    await runtime.close();
  }
}

main().catch((err) => {
  console.error('CLI error:', (err as Error).message);
  process.exit(1);
});
