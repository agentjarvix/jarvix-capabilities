import type { CapabilityHost, CapabilityRun, DueTimer, TimerResult } from "@agentjarvix/sdk/capability";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";

const NoReplyInputSchema = z.strictObject({
  participantReference: z.string().trim().min(1).describe("The participant you wrote to, such as P1."),
  replyBy: z.iso.datetime({ offset: true }).describe(
    "The moment, with its UTC offset, after which the requester is told once that this person did not reply, chosen from the request: hours for something due today, the next day for something without urgency.",
  ),
});
const NoReplyOutputSchema = z.strictObject({
  scheduled: z.boolean(),
  detail: z.string(),
});

function notScheduled(detail: string)
{
  return { scheduled: false, detail };
}

/**
 * Asks the requester once, at the moment given, whether to insist when the person did not reply: one timer per
 * delegation ever. It is of the work alone, so the reply or the end of the delegation cancels it.
 */
export function createNoReplyTool(
  { name, participants, timers }: Pick<CapabilityHost, "name" | "participants" | "timers">,
  run: CapabilityRun,
)
{
  const { owner, requestContext } = run;
  if (run.kind !== "WORK" || run.workCapability !== name || !("workId" in owner)) return {};
  const { workId } = owner;
  return {
    schedule_no_reply_notice: createTool({
      id: "schedule_no_reply_notice",
      description:
        "Call it once, right after a message that needs an answer was SENT to the person you talk to for the requester: when they do not reply by replyBy, this work wakes for you to tell the requester once and ask whether to insist. Their reply cancels it. Never for a one-way notice, and never twice for the same conversation: scheduled false says why.",
      inputSchema: NoReplyInputSchema,
      outputSchema: NoReplyOutputSchema,
      async execute({ participantReference, replyBy }, { abortSignal })
      {
        abortSignal?.throwIfAborted();
        if (Date.parse(replyBy) <= Date.now()) return notScheduled("That moment has already passed.");
        const people = await participants.list(workId, requestContext);
        const participant = people.find(({ reference }) => reference === participantReference);
        if (participant === undefined)
        {
          return notScheduled(
            `${participantReference} is not a participant of this work. Valid ones: ${
              people.map(({ reference }) => reference).join(", ")
            }.`,
          );
        }
        if (participant.status === "WAITING") return notScheduled("Nothing was sent to this person yet.");
        const { timer, created } = await timers.schedule({
          dueAt: replyBy,
          // Of the work alone: a timer that names a person is not cancelled when the work ends.
          workId,
          personId: null,
          ownerGroupId: null,
          conversationId: null,
          sourceId: participant.participantId,
          context:
            "The person you wrote to for the requester did not reply yet. Tell the requester once and ask whether to insist; the conversation stays open, and a later reply still reaches it.",
          settings: { requested: true },
          cancelOn: ["PARTICIPANT_REPLY"],
          idempotencyKey: `no-reply:${workId}`,
        }, requestContext);
        return created
          ? { scheduled: true, detail: `The requester is told if there is no reply by ${timer.dueAt}.` }
          : notScheduled("The one notice of this conversation was already scheduled.");
      },
    }),
  };
}

/** The work itself tells the requester, where the delegation was asked, because it knows what it wrote. */
export function wakeDelegations(due: readonly DueTimer[]): readonly TimerResult[]
{
  return due.map(({ timerId }) => ({ timerId, delivery: { kind: "WAKE_WORK" } }));
}
