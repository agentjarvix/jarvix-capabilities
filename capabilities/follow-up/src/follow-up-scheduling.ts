import type {
  CapabilityDataStore,
  CapabilityRun,
  CapabilitySend,
  CapabilityTimerBinding,
  CapabilityTimerRequest,
  CapabilityTimers,
  CapabilityWorkState,
} from "@agentjarvix/sdk/capability";
import { createTool } from "@mastra/core/tools";
import { createHash } from "node:crypto";
import { z } from "zod";
import { comparable, isAbout, isOnDay, pendingCheckIns, rememberGroupCheckIn } from "./check-ins.ts";
import { type FollowUpTimer, FollowUpTimerSchema } from "./follow-up-policy.ts";
import { localDate } from "./local-date.ts";
import { readStoppedSubjects } from "./stopped-subjects.ts";

const maximumScheduledFollowUps = 100;

const ContextSchema = z.string().trim().min(1).max(1000).describe(
  "What you will say or ask when the moment comes, in words, with whatever you need to write the message then.",
);
const RelevanceSchema = z.number().min(0).max(1).describe(
  "How much this is still worth sending, from 0 to 1, when more than the daily limit of unrequested Follow-ups compete.",
);
const ScheduleOutputSchema = z.strictObject({
  scheduled: z.boolean(),
  reason: z.enum([
    "NOT_IN_THE_FUTURE",
    "NO_AUDIENCE",
    "STOPPED_SUBJECT",
    "ALREADY_SCHEDULED",
    "UNKNOWN_INDEX",
    "ASK_IN_THE_GROUP",
  ]).optional(),
  /** How many earlier Follow-ups the new date took the place of. */
  replaced: z.int().positive().optional(),
  /** The check-in was scheduled for another place, and is no longer there. */
  moved: z.literal(true).optional(),
  scheduledDueAt: z.iso.datetime({ offset: true }).optional(),
  scheduledContext: z.string().optional(),
  stoppedSubjects: z.array(z.string()).readonly().optional(),
});

export const CaseCommitmentInputSchema = z.strictObject({
  dueAt: z.iso.datetime({ offset: true }).describe("The exact moment, with its UTC offset."),
  context: ContextSchema,
  replaces: z.array(z.int().min(0)).max(maximumScheduledFollowUps).describe(
    "The index, in this Case's scheduledFollowUps list, of each earlier Follow-up that no longer holds because the person changed the date of this same matter, its idle check included. Empty when the date of nothing changed. Never one about something else.",
  ),
});

/** The IDs of the Case's Follow-ups in the order the model saw them: the index is the position. */
export const caseFollowUpIndexKey = "follow-up.case-index";
const CaseFollowUpIndexSchema = z.array(z.uuidv7()).readonly();

export const IdleCheckInputSchema = z.strictObject({
  dueAt: z.iso.datetime({ offset: true }).describe(
    "When to check, with its UTC offset: a moment that suits the person, in their timezone.",
  ),
  context: ContextSchema,
  relevance: RelevanceSchema,
});

export const CheckInInputSchema = z.strictObject({
  subject: z.string().trim().min(1).describe(
    "The subject, in the Person's own words, such as \"consulta\" or \"saúde\".",
  ),
  dueAt: z.iso.datetime({ offset: true }).describe("When to check in or remind, with its UTC offset."),
  context: ContextSchema,
  relevance: RelevanceSchema,
  askedPlace: z.enum(["GROUP", "PRIVATE"]).nullable().describe(
    "Only when the Person asks where it arrives: PRIVATE for their private chat with you, GROUP for this group. One already scheduled on the same subject and day then moves there. Null when they did not ask, and never GROUP on your own for something they told you in private.",
  ),
});

function digest(...parts: readonly string[]): string
{
  return createHash("sha256").update(parts.join("\n")).digest("hex");
}

/** A run of a work that has someone to write to. */
interface WorkBinding extends CapabilityTimerBinding
{
  readonly work: CapabilityWorkState;
}

/** Null outside a work, and in one without anyone to write to. */
export function workBinding(run: CapabilityRun): WorkBinding | null
{
  const binding = run.timerBinding;
  if (run.kind !== "WORK" || binding === null || binding.work === null)
  {
    return null;
  }
  return { ...binding, work: binding.work };
}

export function sourceOf(timer: Pick<CapabilityTimerRequest, "settings">): FollowUpTimer["source"]
{
  return FollowUpTimerSchema.parse(timer.settings).source;
}

/** SPENT once the activation's wait was refused for leaving the Case open without an idle check: refused only once. */
const idleCheckRefusalKey = "follow-up.idle-check-refusal";

/**
 * Refuses, once, a step that leaves the Case open without a scheduled idle check, with the Person's timezone, so the
 * model schedules it at the moment the Case's urgency chooses. Once refused, or when the Case already has one, it lets
 * the step go.
 */
export async function idleCheckGuard(timers: CapabilityTimers, run: CapabilityRun): Promise<string | null>
{
  const binding = workBinding(run);
  if (binding === null || run.requestContext.get(idleCheckRefusalKey) === "SPENT") return null;
  const checks = (await timers.list(binding.work.workId, run.requestContext))
    .filter((timer) => sourceOf(timer) === "IDLE_CASE");
  // A scheduled one is enough, and a cancelled one is the Person's choice: "The Person can cancel any Follow-up".
  if (checks.some((entry) => entry.status === "PENDING" || entry.status === "CANCELLED")) return null;
  run.requestContext.set(idleCheckRefusalKey, "SPENT");
  return `This Case stays open without an idle check, so nothing was proposed. Call case_schedule_idle_check with a dueAt chosen by the Case's urgency, in the timezone ${run.timeZone}, then propose the wait again.`;
}

/** The commitments made in a Case and its idle check: both are scheduled for the Case's audience and Case. */
export function createCaseFollowUpTools(
  timers: CapabilityTimers,
  run: CapabilityRun,
  now: () => Date = () => new Date(),
)
{
  return {
    case_schedule_follow_up: createTool({
      id: "case_schedule_follow_up",
      description:
        "Schedule a Follow-up for something this Case's message tells the Person you will do at a given time, as in \"te aviso amanhã\". Use it once for each such commitment, right when you make it, with the exact moment. It is delivered at that moment even outside the usual hours, and you write the message then from the context you give. When this Case already has a scheduled commitment due on that same calendar day, in the person's timezone, nothing is scheduled and the one already scheduled is returned: that commitment is the same, whatever its wording. When the person puts something off or changes its date, give in replaces the indexes of the Follow-ups made for the earlier date: they are cancelled and never delivered. One about something else in this Case stays, so leave it out.",
      inputSchema: CaseCommitmentInputSchema,
      outputSchema: ScheduleOutputSchema,
      async execute(input, context)
      {
        context.abortSignal?.throwIfAborted();
        const binding = workBinding(run);
        if (binding === null) return { scheduled: false, reason: "NO_AUDIENCE" as const };
        if (Date.parse(input.dueAt) <= now().getTime())
        {
          return { scheduled: false, reason: "NOT_IN_THE_FUTURE" as const };
        }
        const listed = CaseFollowUpIndexSchema.parse(run.requestContext.get(caseFollowUpIndexKey) ?? []);
        const replaced = new Set<string>();
        for (const index of input.replaces)
        {
          const timerId = listed[index];
          if (timerId === undefined) return { scheduled: false, reason: "UNKNOWN_INDEX" as const };
          replaced.add(timerId);
        }
        const dueDate = localDate(new Date(input.dueAt), run.timeZone);
        // Each activation of the Case has its own idempotency key, so a Case woken again would schedule the same
        // commitment again: the commitment already scheduled for that day is the same one.
        const scheduledNow = await timers.listPending(binding, maximumScheduledFollowUps, run.requestContext);
        const existing = scheduledNow.find((entry) =>
          sourceOf(entry) === "CASE" && entry.workId === binding.work.workId && !replaced.has(entry.timerId)
          && localDate(new Date(entry.dueAt), run.timeZone) === dueDate
        );
        if (existing !== undefined)
        {
          return {
            scheduled: false,
            reason: "ALREADY_SCHEDULED" as const,
            scheduledDueAt: existing.dueAt,
            scheduledContext: existing.context,
            ...await replace(timers, run, replaced),
          };
        }
        const { timer } = await schedule(timers, run, binding, {
          source: "CASE",
          requested: true,
          relevance: 1,
          dueAt: input.dueAt,
          context: input.context,
          idempotencyKey: `case:${binding.operationId}:${digest(input.dueAt, input.context)}`,
        });
        // The same call made again finds its own Follow-up in the list, which stays.
        replaced.delete(timer.timerId);
        return { scheduled: true, ...await replace(timers, run, replaced) };
      },
    }),
    case_schedule_idle_check: createTool({
      id: "case_schedule_idle_check",
      description:
        "Schedule one check on this open Case in case it stays without activity, at a moment chosen by the Case and its urgency, the more urgent the sooner, the same day included, at a moment that suits the person in their timezone. A Case waiting on a participant or on the Person counts as idle too. It is sent only if the Case is still open and still idle, and it closes nothing. A second one for the same state of the Case is ignored.",
      inputSchema: IdleCheckInputSchema,
      outputSchema: ScheduleOutputSchema,
      async execute(input, context)
      {
        context.abortSignal?.throwIfAborted();
        const binding = workBinding(run);
        if (binding === null) return { scheduled: false, reason: "NO_AUDIENCE" as const };
        if (Date.parse(input.dueAt) <= now().getTime())
        {
          return { scheduled: false, reason: "NOT_IN_THE_FUTURE" as const };
        }
        const { timer, created } = await schedule(timers, run, binding, {
          source: "IDLE_CASE",
          requested: false,
          relevance: input.relevance,
          dueAt: input.dueAt,
          context: input.context,
          idempotencyKey: `idle-case:${binding.work.workId}:${binding.work.revision}`,
        });
        // A Case has one idle check per period of inactivity: a new one replaces the ones still waiting.
        if (created)
        {
          for (const waiting of await timers.list(binding.work.workId, run.requestContext))
          {
            if (
              waiting.status === "PENDING" && waiting.timerId !== timer.timerId
              && sourceOf(waiting) === "IDLE_CASE"
            )
            {
              await timers.cancel(waiting.timerId, run.requestContext);
            }
          }
        }
        return { scheduled: true };
      },
    }),
  };
}

interface Replaced
{
  readonly replaced?: number;
}

/** Cancels the Follow-ups that a new date took the place of, once the new one is scheduled. */
async function replace(
  timers: CapabilityTimers,
  run: CapabilityRun,
  timerIds: ReadonlySet<string>,
): Promise<Replaced>
{
  const cancelled = await Promise.all(
    [...timerIds].map((timerId) => timers.cancel(timerId, run.requestContext)),
  );
  const replaced = cancelled.filter(Boolean).length;
  return replaced === 0 ? {} : { replaced };
}

interface ScheduleValues extends Pick<FollowUpTimer, "requested" | "relevance">
{
  readonly source: "CASE" | "IDLE_CASE";
  readonly dueAt: string;
  readonly context: string;
  readonly idempotencyKey: string;
}

function schedule(timers: CapabilityTimers, run: CapabilityRun, binding: WorkBinding, values: ScheduleValues)
{
  return timers.schedule({
    dueAt: values.dueAt,
    workId: binding.work.workId,
    personId: binding.personId,
    ownerGroupId: binding.ownerGroupId,
    conversationId: binding.conversationId,
    sourceId: binding.work.workId,
    context: values.context,
    settings: {
      source: values.source,
      requested: values.requested,
      relevance: values.relevance,
      subject: null,
    },
    cancelOn: [],
    idempotencyKey: values.idempotencyKey,
  }, run.requestContext);
}

interface CheckInPlace
{
  readonly personId: string | null;
  readonly ownerGroupId: string | null;
  readonly conversationId: string | null;
}

/** Where a check-in arrives: where it was asked, unless the Person asked for their private chat. */
function checkInPlace(
  run: CapabilityRun,
  personId: string,
  askedPlace: z.infer<typeof CheckInInputSchema>["askedPlace"],
): CheckInPlace
{
  const binding = run.timerBinding;
  return binding === null || binding.ownerGroupId === null || askedPlace === "PRIVATE"
    ? { personId, ownerGroupId: null, conversationId: null }
    : { personId: null, ownerGroupId: binding.ownerGroupId, conversationId: binding.conversationId };
}

/** A check-in on a dated fact learned, unrequested, where the fact was told: the Group, or the Person's private chat. */
export function createCheckInTool(
  timers: CapabilityTimers,
  data: CapabilityDataStore,
  run: CapabilityRun,
  now: () => Date = () => new Date(),
)
{
  return {
    schedule_check_in: createTool({
      id: "schedule_check_in",
      description:
        "Schedule one check-in about the Person who is talking: it asks how something went after a dated fact they told you or you learned, such as an appointment. It arrives where it was scheduled, in this group or in their private chat, unless they ask for another place in askedPlace. For a group, name the Person in the context, since everyone there reads it. It is sent only if it still makes sense, at most 2 a day, never on a subject listed in stoppedCheckInSubjects, and a second one for the same subject on the same day is not scheduled, the one already scheduled being returned. A reminder the Person asks for is never a check-in. Choose a moment that suits them from the current time and their timezone.",
      inputSchema: CheckInInputSchema,
      outputSchema: ScheduleOutputSchema,
      async execute(input, context)
      {
        context.abortSignal?.throwIfAborted();
        const { personId } = run;
        if (personId === null) return { scheduled: false, reason: "NO_AUDIENCE" as const };
        const place = checkInPlace(run, personId, input.askedPlace);
        // In private nothing says which group they mean.
        if (input.askedPlace === "GROUP" && place.ownerGroupId === null)
        {
          return { scheduled: false, reason: "ASK_IN_THE_GROUP" as const };
        }
        if (Date.parse(input.dueAt) <= now().getTime())
        {
          return { scheduled: false, reason: "NOT_IN_THE_FUTURE" as const };
        }
        const stopped = await readStoppedSubjects(data, personId, run.requestContext);
        if (stopped.some((existing) => comparable(existing) === comparable(input.subject)))
        {
          return { scheduled: false, reason: "STOPPED_SUBJECT" as const, stoppedSubjects: stopped };
        }
        const dueDate = localDate(new Date(input.dueAt), run.timeZone);
        const pending = await pendingCheckIns(timers, data, run, personId);
        const elsewhere = pending.filter((timer) =>
          timer.ownerGroupId !== place.ownerGroupId && isAbout(timer, input.subject)
          && isOnDay(timer, dueDate, run.timeZone)
        );
        // It stays where it is, and what it says is not repeated here: it may be private.
        if (elsewhere.length > 0 && input.askedPlace === null)
        {
          return { scheduled: false, reason: "ALREADY_SCHEDULED" as const };
        }
        const { timer, created } = await scheduleCheckIn(timers, run, personId, place, input, dueDate);
        // Also one that was already there: a first call may have stopped before keeping whose it is.
        if (timer.status === "PENDING" && place.ownerGroupId !== null)
        {
          await rememberGroupCheckIn(data, run, personId, pending, {
            timerId: timer.timerId,
            ownerGroupId: place.ownerGroupId,
          });
        }
        const cancelled = await Promise.all(
          elsewhere.map(({ timerId }) => timers.cancel(timerId, run.requestContext)),
        );
        const moved = cancelled.some(Boolean) ? { moved: true as const } : {};
        return created
          ? { scheduled: true, ...moved }
          : {
            scheduled: false,
            reason: "ALREADY_SCHEDULED" as const,
            scheduledDueAt: timer.dueAt,
            scheduledContext: timer.context,
            ...moved,
          };
      },
    }),
  };
}

/**
 * One check-in per Person, place, subject and day, whatever the message or the words it came from: the key is the
 * content, so a repeat in a later message, or one the Person already cancelled, is the same check-in. Only a Person who
 * asks for the place gets a new one after a cancelled one, such as when it goes back to where it was.
 */
async function scheduleCheckIn(
  timers: CapabilityTimers,
  run: CapabilityRun,
  personId: string,
  place: CheckInPlace,
  { askedPlace, context, dueAt, relevance, subject }: z.infer<typeof CheckInInputSchema>,
  dueDate: string,
): ReturnType<CapabilityTimers["schedule"]>
{
  const where = place.ownerGroupId === null ? personId : `${personId}:${place.ownerGroupId}`;
  let idempotencyKey = `check-in:${where}:${digest(comparable(subject), dueDate)}`;
  for (;;)
  {
    const kept = await timers.schedule({
      ...place,
      dueAt,
      workId: null,
      sourceId: null,
      context,
      settings: { source: "CHECK_IN", requested: false, relevance, subject },
      cancelOn: [],
      idempotencyKey,
    }, run.requestContext);
    if (kept.created || askedPlace === null || kept.timer.status !== "CANCELLED") return kept;
    idempotencyKey = `check-in:${where}:after:${kept.timer.timerId}`;
  }
}

/** The pace of insistence and the daily limit, as the application, the tenant or the request set them. */
export const FollowUpSettingsSchema = z.object({
  intervalMinutes: z.int().positive().optional(),
  /** How many messages one person gets after the first without answering. */
  maximumAttempts: z.int().positive().default(3),
  /** At most this many unrequested Follow-ups reach one audience per local day. */
  unrequestedDailyLimit: z.int().nonnegative().default(2),
});

/**
 * Insisting with someone who does not answer. The limit does not count the first message, so a limit of 2 is one
 * message and two more. With a pace set, each message schedules when the work looks at that participant again, and
 * their reply cancels it; without one, the model decides from the urgency. A notice goes to many people a few seconds
 * apart, so its work has one timer for all of them, which each message moves: it is due a pace after the last one.
 */
export async function insist(
  timers: CapabilityTimers,
  send: CapabilitySend,
  run: CapabilityRun,
  now: () => Date = () => new Date(),
): Promise<string | null>
{
  const { intervalMinutes, maximumAttempts } = FollowUpSettingsSchema.parse(run.settings);
  if (send.unanswered > maximumAttempts)
  {
    return `This participant got ${
      String(send.unanswered)
    } messages without answering, which is the limit, so nothing was sent. Do not write to them again. Go on with the others; when nobody is left, end the Case as failed with the reason PARTICIPANTS_UNRESPONSIVE. When a person asked for it, and not an application, tell them who did not answer before you end it, unless you already did.`;
  }
  if (intervalMinutes === undefined) return null;
  const dueAt = new Date(now().getTime() + intervalMinutes * 60_000).toISOString();
  const { source, sourceId, context, idempotencyKey } = send.notice === true
    ? {
      source: "NOTICE_ROUND" as const,
      sourceId: null,
      context: "People who got the notice did not answer the last message.",
      // One held for the next day goes out under the same operation, and moves the timer again.
      idempotencyKey: `insist-round:${send.workId}:${send.operationId}:${dueAt}`,
    }
    : {
      source: "INSISTENCE" as const,
      sourceId: send.participantId,
      context: "A participant did not answer the last message.",
      idempotencyKey: `insist:${send.workId}:${send.participantId}:${send.operationId}`,
    };
  const { timer } = await timers.schedule({
    dueAt,
    // Of the work alone: a timer that names a person or a group is deleted with them, and the work goes on.
    workId: send.workId,
    personId: null,
    ownerGroupId: null,
    conversationId: null,
    sourceId,
    context,
    settings: { source, requested: true, relevance: 1, subject: null },
    cancelOn: sourceId === null ? [] : ["PARTICIPANT_REPLY"],
    idempotencyKey,
  }, run.requestContext);
  for (const waiting of await timers.list(send.workId, run.requestContext))
  {
    if (
      waiting.status === "PENDING" && waiting.timerId !== timer.timerId
      && waiting.sourceId === sourceId && sourceOf(waiting) === source
    )
    {
      await timers.cancel(waiting.timerId, run.requestContext);
    }
  }
  return null;
}
