import { EventEmitter } from 'node:events';
import type { LogEntry, LogLevel } from '../types.ts';

export class LoggerService extends EventEmitter {
  private readonly maxLogs: number;
  private logs: LogEntry[] = [];

  constructor(maxLogs = 500) {
    super();
    this.maxLogs = maxLogs;
  }

  getTehranTime(date = new Date()): string {
    // Iran abolished DST in 2022; Asia/Tehran is fixed UTC+03:30.
    const tehranOffsetMs = (3 * 60 + 30) * 60 * 1000;
    const utcMs = date.getTime() + date.getTimezoneOffset() * 60 * 1000;
    const tehranDate = new Date(utcMs + tehranOffsetMs);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(tehranDate.getHours())}:${pad(tehranDate.getMinutes())}:${pad(tehranDate.getSeconds())}`;
  }

  log(level: LogLevel, message: string, meta: unknown = null): LogEntry {
    const now = new Date();
    const entry: LogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: now.toISOString(),
      timeTehran: this.getTehranTime(now),
      level,
      message,
      meta,
    };

    this.logs.unshift(entry);
    if (this.logs.length > this.maxLogs) {
      this.logs.pop();
    }

    if (process.env.NODE_ENV !== 'test') {
      const prefix = `[${entry.timeTehran} Tehran] [${level.toUpperCase()}]`;
      if (level === 'error') {
        console.error(prefix, message, meta ?? '');
      } else if (level === 'warn') {
        console.warn(prefix, message, meta ?? '');
      } else {
        console.log(prefix, message, meta ?? '');
      }
    }

    this.emit('log', entry);
    return entry;
  }

  info(message: string, meta: unknown = null): LogEntry {
    return this.log('info', message, meta);
  }

  success(message: string, meta: unknown = null): LogEntry {
    return this.log('success', message, meta);
  }

  warn(message: string, meta: unknown = null): LogEntry {
    return this.log('warn', message, meta);
  }

  error(message: string, meta: unknown = null): LogEntry {
    return this.log('error', message, meta);
  }

  getLogs(limit = 100, level: string | null = null): LogEntry[] {
    let result = this.logs;
    if (level && level !== 'all') {
      result = result.filter((entry) => entry.level === level);
    }
    return result.slice(0, Math.max(1, Math.min(limit, this.maxLogs)));
  }

  clear(): void {
    this.logs = [];
    this.emit('cleared');
  }
}
