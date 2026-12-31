import type { CapabilityParticipant, CapabilityRun } from "@agentjarvix/sdk/capability";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { keepNotice, namePlaceholder, type NoticeHost, noticeWork, requesterPlaceholder } from "./notice.ts";

/** The number sends 8 messages a minute at most, and the timers of other people wait while the sweep sends these. */
export const spacingMs = 8_000;

export const SendNoticeInputSchema = z.strictObject({
  text: z.string().trim().min(1).refine(
    (text) => text.includes(namePlaceholder),
    `The greeting needs ${namePlaceholder}`,
  ).refine(
    (text) => text.split(requesterPlaceholder).length === 2,
    `The greeting must contain ${requesterPlaceholder} literally, exactly once, where the name of whom you write for goes; never write the name itself, code puts it in`,
  ).refine(
    (text) => !/[{}]/u.test(text.replaceAll(requesterPlaceholder, "").replaceAll(namePlaceholder, "")),
    `The only marks in the text are ${namePlaceholder} and ${requesterPlaceholder}, written exactly so`,
  ).describe(
    `The notice, the same for everyone, written from the request and asking for the confirmation. Its greeting presents you: put ${namePlaceholder} where each person's name goes and ${requesterPlaceholder} literally, exactly once, where the name of whom you write for goes. Code puts both in.`,
  ),
  participantReferences: z.array(z.string().trim().min(1)).min(1).optional().describe(
    "Who receives it, by reference, such as P1. Without it, every participant who was not contacted yet.",
  ),
  noticeOnly: z.boolean().describe(
    "Whether this notice and its answers are all that the request asks for. When true, the work ends by itself once everyone answered; when false, the work wakes then.",
  ),
});
const SendNoticeOutputSchema = z.strictObject({
  scheduled: z.number().int().nonnegative(),
  reason: z.enum(["NO_ONE_TO_WRITE_TO", "UNKNOWN_PARTICIPANT", "ALREADY_CONTACTED"]).optional(),
  participantReferences: z.array(z.string()).readonly().optional(),
  text: z.string().optional(),
});

/** Who the notice is for, or why it cannot go to them. */
function recipients(
  people: readonly CapabilityParticipant[],
  references: readonly string[] | undefined,
): readonly CapabilityParticipant[]
{
  return references === undefined
    ? people.filter(({ status }) => status === "WAITING")
    : people.filter(({ reference }) => references.includes(reference));
}

export function createNoticeTools(
  host: NoticeHost,
  run: CapabilityRun,
  now: () => Date = () => new Date(),
)
{
  const workId = noticeWork(run);
  if (workId === null) return {};
  return {
    send_notice: createTool({
      id: "send_notice",
      description:
        "Send the same notice to a list of participants of this work and follow who confirmed. You write one text and code sends it to each person with their name, at the pace of the number, in the hours of the tenant; what does not fit in the number's limit for the day goes out on the next one. It is for telling people something, not for choosing among them. A work has one notice: calling it again sends the text already kept to the people who were left out, and no one gets it twice.",
      inputSchema: SendNoticeInputSchema,
      outputSchema: SendNoticeOutputSchema,
      async execute({ text, participantReferences, noticeOnly }, context)
      {
        context.abortSignal?.throwIfAborted();
        const { requestContext } = run;
        const people = await host.participants.list(workId, requestContext);
        const unknown = (participantReferences ?? [])
          .filter((named) => !people.some(({ reference }) => reference === named));
        if (unknown.length > 0)
        {
          return { scheduled: 0, reason: "UNKNOWN_PARTICIPANT" as const, participantReferences: unknown };
        }
        const chosen = recipients(people, participantReferences);
        const contacted = chosen.filter(({ status }) => status !== "WAITING");
        if (contacted.length > 0)
        {
          return {
            scheduled: 0,
            reason: "ALREADY_CONTACTED" as const,
            participantReferences: contacted.map(({ reference }) => reference),
          };
        }
        if (chosen.length === 0) return { scheduled: 0, reason: "NO_ONE_TO_WRITE_TO" as const };
        const notice = await keepNotice(host, workId, { text, noticeOnly }, requestContext);
        const start = now().getTime();
        let scheduled = 0;
        for (const { participantId } of chosen)
        {
          const { created } = await host.timers.schedule({
            dueAt: new Date(start + scheduled * spacingMs).toISOString(),
            // Of the work alone, as the insistence of Follow-up: a timer that names a person is deleted with them.
            workId,
            personId: null,
            ownerGroupId: null,
            conversationId: null,
            sourceId: participantId,
            context: "The notice of this work, for one participant.",
            settings: { requested: true },
            cancelOn: [],
            idempotencyKey: `notice:${workId}:${participantId}`,
          }, requestContext);
          if (created) scheduled += 1;
        }
        return { scheduled, text: notice.text };
      },
    }),
  };
}
