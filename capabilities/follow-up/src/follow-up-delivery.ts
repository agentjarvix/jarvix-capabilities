import type {
  CapabilityDelivery,
  CapabilityRun,
  CapabilityTimers,
  DueTimer,
  TimerDelivery,
  TimerResult,
} from "@agentjarvix/sdk/capability";
import { z } from "zod";
import { decideFollowUps, FollowUpTimerSchema } from "./follow-up-policy.ts";
import { FollowUpSettingsSchema, sourceOf } from "./follow-up-scheduling.ts";

/** Wider than any timezone offset, so every unrequested delivery of the audience's local day is counted. */
const deliveryLookbackMs = 48 * 60 * 60 * 1000;

const LocaleSchema = z.enum(["en", "es", "pt-BR"]);

/** The one flat object the model fills. */
export const FollowUpModelOutputSchema = z.strictObject({
  decision: z.enum(["SEND", "NOT_RELEVANT"]).describe(
    "SEND to write the message now; NOT_RELEVANT only for an unrequested Follow-up that no longer makes sense.",
  ),
  message: z.string().trim().optional().describe(
    "The message to send, written from the Follow-up's context in the Person's language. Only with SEND.",
  ),
  language: LocaleSchema.optional().describe("The language of the message: en, es or pt-BR. Only with SEND."),
});
type FollowUpModelOutput = z.infer<typeof FollowUpModelOutputSchema>;

/** What the model fills for a requested Follow-up, which is always sent: it cannot answer that it is not relevant. */
export const RequestedFollowUpModelOutputSchema = z.strictObject({
  decision: z.literal("SEND"),
  message: z.string().trim().min(1).describe(
    "The message to send, written from the Follow-up's context in the Person's language.",
  ),
  language: LocaleSchema.optional().describe("The language of the message: en, es or pt-BR."),
});

const MessageSchema = z.string().trim().min(1);

function deliver(
  delivery: CapabilityDelivery,
  timer: DueTimer,
  run: CapabilityRun,
  signal: AbortSignal,
): Promise<TimerDelivery>
{
  const { source, requested } = FollowUpTimerSchema.parse(timer.settings);
  return delivery.deliver<FollowUpModelOutput>(
    {
      timer,
      context: {
        followUp: {
          source,
          requested,
          dueAt: timer.dueAt,
          scheduledAt: timer.createdAt,
          context: timer.context,
        },
      },
      answer: requested ? RequestedFollowUpModelOutputSchema : FollowUpModelOutputSchema,
      // NOT_RELEVANT ignores message and language: a model that must fill every field of a strict schema fills them
      // anyway, and that is no reason to fail the Follow-up.
      message: ({ decision, message, language }) =>
        Promise.resolve(
          decision === "NOT_RELEVANT"
            ? null
            : { text: MessageSchema.parse(message), ...(language === undefined ? {} : { locale: language }) },
        ),
    },
    run,
    signal,
  );
}

/**
 * What becomes of the due Follow-ups of one audience: the daily limit decides the whole set, then each one is
 * delivered on its own, so one that fails does not stop the others. Insisting wakes the work instead.
 */
export async function deliverFollowUps(
  timers: CapabilityTimers,
  delivery: CapabilityDelivery,
  due: readonly DueTimer[],
  run: CapabilityRun,
  signal: AbortSignal,
  now: Date = new Date(),
): Promise<readonly TimerResult[]>
{
  const results: TimerResult[] = due.filter((timer) => sourceOf(timer) === "INSISTENCE")
    .map(({ timerId }) => ({ timerId, delivery: { kind: "WAKE_WORK" } }));
  const followUps = due.filter((timer) => sourceOf(timer) !== "INSISTENCE");
  const first = followUps[0];
  if (first === undefined) return results;
  const { unrequestedDailyLimit } = FollowUpSettingsSchema.parse(run.settings);
  const deliveredUnrequestedAt = await timers.unrequestedDeliveries(
    { personId: first.personId, ownerGroupId: first.ownerGroupId },
    new Date(now.getTime() - deliveryLookbackMs).toISOString(),
    run.requestContext,
  );
  for (const { followUp, verdict } of decideFollowUps(followUps, {
    timeZone: run.timeZone,
    deliveredUnrequestedAt,
    unrequestedDailyLimit,
  }, now))
  {
    signal.throwIfAborted();
    results.push({
      timerId: followUp.timerId,
      delivery: verdict === "DROP_DAILY_LIMIT"
        ? { kind: "DROPPED", reason: "DAILY_LIMIT" }
        : await deliverOrRetry(delivery, followUp, run, signal),
    });
  }
  return results;
}

/** A delivery that cannot be made is tried again later, with a growing delay, until the end of its due day. */
async function deliverOrRetry(
  delivery: CapabilityDelivery,
  timer: DueTimer,
  run: CapabilityRun,
  signal: AbortSignal,
): Promise<TimerDelivery>
{
  try
  {
    return await deliver(delivery, timer, run, signal);
  }
  catch
  {
    signal.throwIfAborted();
    return { kind: "RETRY" };
  }
}
