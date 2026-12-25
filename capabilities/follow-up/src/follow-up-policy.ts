import type { CapabilityTimerRequest } from "@agentjarvix/sdk/capability";
import { z } from "zod";
import { localDate } from "./local-date.ts";

/** What a Follow-up keeps in its timer, beyond what every timer has. */
export const FollowUpTimerSchema = z.strictObject({
  /**
   * INSISTENCE wakes the work about a participant who did not answer, and NOTICE_ROUND about everyone who got a notice
   * and did not; the others become a message.
   */
  source: z.enum(["CHECK_IN", "IDLE_CASE", "CASE", "INSISTENCE", "NOTICE_ROUND"]),
  requested: z.boolean(),
  relevance: z.number().min(0).max(1),
  /** The subject of a check-in, in the Person's own words; null for any other Follow-up. */
  subject: z.string().trim().min(1).nullable(),
});
export type FollowUpTimer = z.infer<typeof FollowUpTimerSchema>;

/** A Follow-up as its timer has it. */
export interface FollowUp extends Pick<CapabilityTimerRequest, "dueAt" | "settings">
{
  readonly timerId: string;
}

/** What one sweep does with one due Follow-up. */
export type FollowUpVerdict = "DELIVER" | "DROP_DAILY_LIMIT";

export interface FollowUpDecision<Due extends FollowUp>
{
  readonly followUp: Due;
  readonly verdict: FollowUpVerdict;
}

/** The audience a sweep decides for: one Person, or the whole of one Group, in its own timezone. */
export interface FollowUpAudience
{
  readonly timeZone: string;
  /** Unrequested Follow-ups already delivered to this audience, with the instant of each delivery. */
  readonly deliveredUnrequestedAt: readonly string[];
  /** How many unrequested Follow-ups it may get in one local day. */
  readonly unrequestedDailyLimit: number;
}

function mostRelevantFirst(first: FollowUp, second: FollowUp): number
{
  return FollowUpTimerSchema.parse(second.settings).relevance
      - FollowUpTimerSchema.parse(first.settings).relevance
    || Date.parse(first.dueAt) - Date.parse(second.dueAt) || first.timerId.localeCompare(second.timerId);
}

/**
 * Apply the delivery rules to the due Follow-ups of one audience, as a set.
 * A requested Follow-up is always delivered and never counts against the limit. Of the unrequested ones the most
 * relevant (then the earliest due) fill what is left of the daily limit, which counts the day each one is delivered,
 * and the others are dropped. There is no delivery window here: the tenant's hours are the base's.
 */
export function decideFollowUps<Due extends FollowUp>(
  due: readonly Due[],
  audience: FollowUpAudience,
  now: Date,
): readonly FollowUpDecision<Due>[]
{
  const today = localDate(now, audience.timeZone);
  const deliveredToday =
    audience.deliveredUnrequestedAt.filter((instant) =>
      localDate(new Date(instant), audience.timeZone) === today
    ).length;
  const room = Math.max(0, audience.unrequestedDailyLimit - deliveredToday);
  const requested = (followUp: Due): boolean => FollowUpTimerSchema.parse(followUp.settings).requested;
  const delivered = new Set(
    due.filter((followUp) => !requested(followUp)).toSorted(mostRelevantFirst).slice(0, room)
      .map((followUp) => followUp.timerId),
  );
  return due.map((followUp): FollowUpDecision<Due> => ({
    followUp,
    verdict: requested(followUp) || delivered.has(followUp.timerId) ? "DELIVER" : "DROP_DAILY_LIMIT",
  }));
}
