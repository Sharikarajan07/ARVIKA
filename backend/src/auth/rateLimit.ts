interface RateLimitEntry {
  failures: number;
  resetAt: number;
}

export class LoginRateLimiter {
  private readonly maxFailures: number;
  private readonly windowMs: number;
  private readonly entries = new Map<string, RateLimitEntry>();

  constructor(maxFailures = 5, windowMs = 60_000) {
    this.maxFailures = maxFailures;
    this.windowMs = windowMs;
  }

  public isBlocked(key: string): boolean {
    const entry = this.entries.get(key);
    if (!entry) return false;
    if (Date.now() > entry.resetAt) {
      this.entries.delete(key);
      return false;
    }
    return entry.failures >= this.maxFailures;
  }

  public recordFailure(key: string): void {
    const now = Date.now();
    const entry = this.entries.get(key);
    if (!entry || now > entry.resetAt) {
      this.entries.set(key, { failures: 1, resetAt: now + this.windowMs });
      return;
    }
    entry.failures += 1;
  }

  public reset(key: string): void {
    this.entries.delete(key);
  }
}
