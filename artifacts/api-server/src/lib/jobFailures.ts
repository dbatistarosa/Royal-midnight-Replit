import { logger } from "./logger.js";

/** One bad item must not stop the rest of a scheduled job, and must not let the
 *  job finish as a success either. */
export class JobFailures {
  private readonly reasons: string[] = [];
  constructor(private readonly job: string) {}

  record(step: string, err: unknown): void {
    logger.error({ err, job: this.job, step }, "scheduled job step failed");
    this.reasons.push(`${step}: ${(err as Error).message}`);
  }

  async guard(step: string, work: () => Promise<unknown>): Promise<void> {
    try { await work(); } catch (err) { this.record(step, err); }
  }

  throwIfAny(): void {
    if (this.reasons.length > 0) throw new Error(`${this.job}: ${this.reasons.join("; ")}`);
  }
}
