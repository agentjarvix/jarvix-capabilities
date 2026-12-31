import type {
  CapabilityDataStore,
  CapabilityRun,
  CapabilityTimers,
  JsonObject,
} from "@agentjarvix/sdk/capability";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { isAbout, pendingCheckIns } from "./check-ins.ts";
import { FollowUpTimerSchema } from "./follow-up-policy.ts";
import { caseFollowUpIndexKey, sourceOf, workBinding } from "./follow-up-scheduling.ts";
import { readStoppedSubjects, resumeSubject, stopSubject } from "./stopped-subjects.ts";

/** The Follow-up IDs of this turn's list, in the order the model saw them: its index is the position. */
export const followUpIndexKey = "follow-up.index";
/** The model sees at most this many scheduled Follow-ups of the turn's audience. */
export const maximumListedFollowUps = 20;
/** A Case's own scheduled Follow-ups are looked for among at most this many of its audience's. */
const maximumCaseFollowUps = 100;

const FollowUpIndexSchema = z.array(z.uuidv7()).readonly();

/** List the audience's scheduled Follow-ups and retain their order so a later cancellation resolves against it. */
async function projectFollowUps(timers: CapabilityTimers, run: CapabilityRun): Promise<readonly JsonObject[]>
{
  const listed = run.timerBinding === null
    ? []
    : await timers.listPending(run.timerBinding, maximumListedFollowUps, run.requestContext);
  run.requestContext.set(followUpIndexKey, listed.map((followUp) => followUp.timerId));
  return listed.map((followUp, index) =>
  {
    const { subject } = FollowUpTimerSchema.parse(followUp.settings);
    return {
      index,
      summary: followUp.context,
      dueAt: followUp.dueAt,
      ...(subject === null ? {} : { subject }),
    };
  });
}

/**
 * The scheduled Follow-ups of one Case, from the audience it is worked for, so a commitment is never scheduled
 * twice, in an order that is retained so a new date replaces the ones it points to.
 */
async function projectCaseFollowUps(
  timers: CapabilityTimers,
  run: CapabilityRun,
): Promise<readonly JsonObject[]>
{
  const binding = workBinding(run);
  if (binding === null) return [];
  const scheduled = (await timers.listPending(binding, maximumCaseFollowUps, run.requestContext))
    .filter((followUp) => followUp.workId === binding.work.workId);
  run.requestContext.set(caseFollowUpIndexKey, scheduled.map((followUp) => followUp.timerId));
  return scheduled
    .map((followUp, index) => ({
      index,
      source: sourceOf(followUp),
      dueAt: followUp.dueAt,
      context: followUp.context,
    }));
}

/** What the model sees of the Follow-ups in the turn's state. */
export async function followUpContext(
  timers: CapabilityTimers,
  data: CapabilityDataStore,
  run: CapabilityRun,
): Promise<JsonObject>
{
  if (run.kind === "WORK") return { scheduledFollowUps: await projectCaseFollowUps(timers, run) };
  if (run.kind !== "CONVERSATION") return {};
  return {
    followUps: await projectFollowUps(timers, run),
    ...(run.ownConversation && run.personId !== null
      ? { stoppedCheckInSubjects: await readStoppedSubjects(data, run.personId, run.requestContext) }
      : {}),
  };
}

const CancelInputSchema = z.strictObject({
  index: z.number().int().min(0).describe("The index of the Follow-up in this turn's followUps list."),
});
const CancelOutputSchema = z.strictObject({
  cancelled: z.boolean(),
  reason: z.enum(["UNKNOWN_INDEX", "NOT_SCHEDULED"]).optional(),
});
const SubjectInputSchema = z.strictObject({
  subject: z.string().trim().min(1).describe("The subject, in the Person's own words."),
});
const SubjectOutputSchema = z.strictObject({ stoppedSubjects: z.array(z.string()).readonly() });
const StopOutputSchema = SubjectOutputSchema.extend({ cancelledCheckIns: z.number().int().nonnegative() });

export function createFollowUpTools(timers: CapabilityTimers, data: CapabilityDataStore, run: CapabilityRun)
{
  return {
    cancel_follow_up: createTool({
      id: "cancel_follow_up",
      description:
        "Cancel one scheduled Follow-up the Person no longer wants, by its index in this turn's followUps list. A cancelled Follow-up is never delivered. An index outside the list, or a Follow-up that is no longer scheduled, is refused and changes nothing.",
      inputSchema: CancelInputSchema,
      outputSchema: CancelOutputSchema,
      async execute(input, context)
      {
        context.abortSignal?.throwIfAborted();
        const retained = run.requestContext.get(followUpIndexKey);
        const id = run.timerBinding === null || retained === undefined
          ? undefined
          : FollowUpIndexSchema.parse(retained)[input.index];
        if (run.timerBinding === null || id === undefined)
        {
          return { cancelled: false, reason: "UNKNOWN_INDEX" as const };
        }
        return await timers.cancel(id, run.requestContext)
          ? { cancelled: true }
          : { cancelled: false, reason: "NOT_SCHEDULED" as const };
      },
    }),
    stop_check_ins: createTool({
      id: "stop_check_ins",
      description:
        "Stop check-ins on one subject when the Person asks you not to ask about it anymore, using their own words for the subject. It changes only that subject and also cancels the check-ins on it that are still scheduled, in private and in the groups.",
      inputSchema: SubjectInputSchema,
      outputSchema: StopOutputSchema,
      async execute(input, context)
      {
        context.abortSignal?.throwIfAborted();
        const personId = actorPersonId(run);
        const stoppedSubjects = await stopSubject(data, personId, input.subject, run.requestContext);
        return {
          stoppedSubjects,
          cancelledCheckIns: await cancelCheckIns(timers, data, run, personId, input.subject),
        };
      },
    }),
    resume_check_ins: createTool({
      id: "resume_check_ins",
      description:
        "Allow check-ins on one subject again when the Person asks for them. It changes only that subject.",
      inputSchema: SubjectInputSchema,
      outputSchema: SubjectOutputSchema,
      async execute(input, context)
      {
        context.abortSignal?.throwIfAborted();
        return {
          stoppedSubjects: await resumeSubject(data, actorPersonId(run), input.subject, run.requestContext),
        };
      },
    }),
  };
}

async function cancelCheckIns(
  timers: CapabilityTimers,
  data: CapabilityDataStore,
  run: CapabilityRun,
  personId: string,
  subject: string,
): Promise<number>
{
  const cancelled = await Promise.all(
    (await pendingCheckIns(timers, data, run, personId)).filter((checkIn) => isAbout(checkIn, subject))
      .map((checkIn) => timers.cancel(checkIn.timerId, run.requestContext)),
  );
  return cancelled.filter(Boolean).length;
}

function actorPersonId(run: CapabilityRun): string
{
  if (run.personId === null) throw new Error("Check-in settings need an identified Person");
  return run.personId;
}
