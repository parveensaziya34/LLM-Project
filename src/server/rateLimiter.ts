export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

export class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  check(key: string, now = Date.now()): RateLimitDecision {
    const cutoff = now - this.windowMs;
    const timestamps = (this.hits.get(key) ?? []).filter((t) => t > cutoff);

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.hits.set(key, timestamps);
      return { allowed: false, retryAfterSeconds, remaining: 0 };
    }

    timestamps.push(now);
    this.hits.set(key, timestamps);

    // Opportunistic cleanup so memory stays bounded
    if (this.hits.size > 5000) {
      for (const [k, vals] of this.hits.entries()) {
        if (vals.every((t) => t <= cutoff)) {
          this.hits.delete(k);
        }
      }
    }

    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
    };
  }
}

export class DailySpendCapTracker {
  private currentDayKey = '';
  private spendUsd = 0;
  private callCount = 0;

  constructor(
    private readonly maxDailyUsd = 5.0,
    private readonly maxDailyCalls = 2500,
  ) {
    this.currentDayKey = this.utcDay();
  }

  private utcDay(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private rollOverIfNeeded(): void {
    const today = this.utcDay();
    if (today !== this.currentDayKey) {
      this.currentDayKey = today;
      this.spendUsd = 0;
      this.callCount = 0;
    }
  }

  canSpend(estimatedReservationUsd = 0.004): { allowed: boolean; remainingUsd: number } {
    this.rollOverIfNeeded();
    const allowed =
      this.spendUsd + estimatedReservationUsd <= this.maxDailyUsd &&
      this.callCount < this.maxDailyCalls;
    return {
      allowed,
      remainingUsd: Math.max(0, Number((this.maxDailyUsd - this.spendUsd).toFixed(4))),
    };
  }

  recordCall(inputChars: number, outputChars: number): void {
    this.rollOverIfNeeded();
    // Conservative upper-bound token pricing ($1.50/1M input, $6.00/1M output) + $0.002 safety margin
    const estInTokens = Math.ceil(inputChars / 3.5) + 600; // includes system instruction
    const estOutTokens = Math.ceil(outputChars / 3.5) + 150;
    const estCost = (estInTokens / 1_000_000) * 1.5 + (estOutTokens / 1_000_000) * 6.0 + 0.002;
    this.spendUsd += estCost;
    this.callCount += 1;
  }

  getSnapshot(): { day: string; spendUsd: number; maxDailyUsd: number; callCount: number } {
    this.rollOverIfNeeded();
    return {
      day: this.currentDayKey,
      spendUsd: Number(this.spendUsd.toFixed(4)),
      maxDailyUsd: this.maxDailyUsd,
      callCount: this.callCount,
    };
  }
}
