interface Bucket {
  timestamps: number[];
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtSeconds: number;
  retryAfterSeconds: number;
}

export class SlidingWindowLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly buckets = new Map<string, Bucket>();

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(key: string, consume = true, now = Date.now(), customLimit?: number | null): RateLimitResult {
    const effectiveLimit =
      customLimit !== undefined && customLimit !== null ? customLimit : this.maxRequests;

    if (effectiveLimit <= 0) {
      return {
        allowed: true,
        limit: 0,
        remaining: 0,
        resetAtSeconds: Math.ceil((now + this.windowMs) / 1000),
        retryAfterSeconds: 0,
      };
    }

    const cutoff = now - this.windowMs;
    const bucket = this.buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

    if (bucket.timestamps.length >= effectiveLimit) {
      const oldest = bucket.timestamps[0];
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - now);
      this.buckets.set(key, bucket);
      return {
        allowed: false,
        limit: effectiveLimit,
        remaining: 0,
        resetAtSeconds: Math.ceil((oldest + this.windowMs) / 1000),
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    if (consume) {
      bucket.timestamps.push(now);
      this.buckets.set(key, bucket);
    }

    // Prevent unbounded memory growth from unique IPs over long daemon uptime.
    if (this.buckets.size > 5000) {
      for (const [k, b] of this.buckets.entries()) {
        if (b.timestamps.every((ts) => ts <= cutoff)) {
          this.buckets.delete(k);
        }
      }
    }

    return {
      allowed: true,
      limit: effectiveLimit,
      remaining: Math.max(0, effectiveLimit - bucket.timestamps.length),
      resetAtSeconds: Math.ceil((now + this.windowMs) / 1000),
      retryAfterSeconds: 0,
    };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}
