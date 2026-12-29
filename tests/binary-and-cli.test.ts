import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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

describe('Admin CLI (src/cli.ts)', () => {
  test('creates keys, runs doctor, exports and imports backups cleanly', () => {
    const dataDir = makeTempDir('chandshod-cli-a-');
    const dataDirB = makeTempDir('chandshod-cli-b-');
    const backupFile = path.join(dataDir, 'backup.json');

    const createProc = Bun.spawnSync(['bun', 'run', 'src/cli.ts', 'keys', 'create', 'CLI Test Bot'], {
      env: { ...process.env, DATA_DIR: dataDir, NODE_ENV: 'test' },
      stdout: 'pipe',
      stderr: 'pipe',
    });
    expect(createProc.exitCode).toBe(0);
    const createOut = createProc.stdout.toString();
    expect(createOut).toContain('Secret: csk_');

    const doctorProc = Bun.spawnSync(['bun', 'run', 'src/cli.ts', 'doctor'], {
      env: { ...process.env, DATA_DIR: dataDir, NODE_ENV: 'test' },
      stdout: 'pipe',
      stderr: 'pipe',
    });
    expect(doctorProc.exitCode).toBe(0);
    expect(doctorProc.stdout.toString()).toContain('Storage driver:    sqlite');
    expect(doctorProc.stdout.toString()).toContain('Stored API keys:   1');

    const exportProc = Bun.spawnSync(['bun', 'run', 'src/cli.ts', 'backup', 'export', backupFile], {
      env: { ...process.env, DATA_DIR: dataDir, NODE_ENV: 'test' },
      stdout: 'pipe',
      stderr: 'pipe',
    });
    expect(exportProc.exitCode).toBe(0);
    expect(fs.existsSync(backupFile)).toBe(true);

    const importProc = Bun.spawnSync(['bun', 'run', 'src/cli.ts', 'backup', 'import', backupFile], {
      env: { ...process.env, DATA_DIR: dataDirB, NODE_ENV: 'test' },
      stdout: 'pipe',
      stderr: 'pipe',
    });
    expect(importProc.exitCode).toBe(0);
    expect(importProc.stdout.toString()).toContain('1 API keys restored');
  });
});
