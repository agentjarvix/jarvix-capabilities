import type {
  CapabilityDelivery,
  CapabilityHost,
  CapabilityRun,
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
 * What a timer that insists does: a round of a notice wakes the work only while someone in it did not answer. Notice
 * has the same rule in isMissing, and each package tests the same cases.
 */
async function insistence(
  { participants }: Pick<FollowUpHost, "participants">,
  timer: DueTimer,
  { requestContext }: CapabilityRun,
): Promise<TimerDelivery>
{
  const { workId } = timer;
  if (sourceOf(timer) === "INSISTENCE" || workId === null) return { kind: "WAKE_WORK" };
  try
  {
    const people = await participants.list(workId, requestContext);
    return people.some(({ answer, outcome, status }) =>
        answer === null && outcome === null && (status === "CONTACTED" || status === "REPLIED")
      )
      ? { kind: "WAKE_WORK" }
      : { kind: "DROPPED", reason: "NOT_RELEVANT" };
  }
  catch
  {
    return { kind: "RETRY" };
  }
}

function insists(timer: DueTimer): boolean
{
  const source = sourceOf(timer);
  return source === "INSISTENCE" || source === "NOTICE_ROUND";
}

type FollowUpHost = Pick<CapabilityHost, "delivery" | "participants" | "timers">;

/**
 * What becomes of the due Follow-ups of one audience: the daily limit decides the whole set, then each one is
 * delivered on its own, so one that fails does not stop the others. Insisting wakes the work instead.
 */
export async function deliverFollowUps(
  host: FollowUpHost,
  due: readonly DueTimer[],
  run: CapabilityRun,
  signal: AbortSignal,
  now: Date = new Date(),
): Promise<readonly TimerResult[]>
{
  const { delivery, timers } = host;
  const results: TimerResult[] = await Promise.all(
    due.filter(insists).map(async (timer) => ({
      timerId: timer.timerId,
      delivery: await insistence(host, timer, run),
    })),
  );
  const followUps = due.filter((timer) => !insists(timer));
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
