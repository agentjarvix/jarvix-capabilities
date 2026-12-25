import type { TavilyQuota, TavilyQuotaReservation } from "@agentjarvix/sdk/capability";

/** Counts as Jarvix's `tavily_quota` row of the month does, in memory. */
export class ControlledTavilyQuota implements TavilyQuota
{
  reservations = 0;
  private exhausted = false;

  reserve(cap: number): Promise<TavilyQuotaReservation | null>
  {
    if (this.exhausted || this.reservations >= cap) return Promise.resolve(null);
    this.reservations += 1;
    return Promise.resolve({ month: "2026-12-01" });
  }

  exhaust(): Promise<void>
  {
    this.exhausted = true;
    return Promise.resolve();
  }
}
