import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function isCompiledBinary(): boolean {
  const mainPath = typeof Bun !== 'undefined' ? Bun.main : '';
  return mainPath.startsWith('/$bunfs/') || mainPath.startsWith('B:\\~BUN\\') || Boolean(process.env.CHANDSHOD_COMPILED);
}

export function isServerlessRuntime(): boolean {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.SERVERLESS === '1');
}

export function resolveRootDir(): string {
  if (isCompiledBinary()) {
    // Compiled single-file executables anchor next to the binary, not process.cwd(),
    // so systemd and Windows Task Scheduler never lose the data folder.
    return path.dirname(process.execPath);
  }
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(currentDir, '..', '..');
}

export function resolveDataDir(overrideDir?: string): string {
  if (overrideDir) return path.resolve(overrideDir);
  if (process.env.DATA_DIR) return path.resolve(process.env.DATA_DIR);
  return path.join(resolveRootDir(), 'data');
}

export function resolvePublicDir(): string {
  return path.join(resolveRootDir(), 'public');
}

export function ensureWritableDir(dirPath: string): void {
  fs.mkdirSync(dirPath, { recursive: true });
  const probe = path.join(dirPath, `.write-probe-${process.pid}-${Date.now()}`);
  fs.writeFileSync(probe, 'ok', 'utf-8');
  fs.unlinkSync(probe);
}
