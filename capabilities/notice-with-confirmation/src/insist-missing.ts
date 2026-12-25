import type { CapabilityRun, DueTimer } from "@agentjarvix/sdk/capability";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { isMissing, namePlaceholder, type NoticeHost, noticeWork } from "./notice.ts";
import { spacingMs } from "./send-notice.ts";

/** The settings of a timer that insists; the timer of the notice itself has no text. */
const InsistenceSchema = z.object({ insistence: z.string().min(1).optional() });

export const InsistMissingInputSchema = z.strictObject({
  text: z.string().trim().min(1).refine(
    (text) => text.split(namePlaceholder).length <= 2,
    `The text has ${namePlaceholder} at most once`,
  ).refine(
    (text) => !/[{}]/u.test(text.replaceAll(namePlaceholder, "")),
    `The only mark in the text is ${namePlaceholder}, written exactly so`,
  ).describe(
    `A short message, the same for everyone, that asks again for the confirmation in other words than the notice. Put ${namePlaceholder} where each person's name goes, at most once; code puts it in.`,
  ),
});
const InsistMissingOutputSchema = z.strictObject({
  scheduled: z.number().int().nonnegative(),
  reason: z.enum(["NOTHING_TO_SEND"]).optional(),
});

/** What a timer insists with, or null for the timer of the notice itself. */
export function insistenceOf({ settings }: Pick<DueTimer, "settings">): string | null
{
  return InsistenceSchema.parse(settings).insistence ?? null;
}

/** The model writes the text once; code sends it to each person, at the pace of the number. */
export function createInsistenceTools(
  { participants, timers }: Pick<NoticeHost, "participants" | "timers">,
  run: CapabilityRun,
  now: () => Date = () => new Date(),
)
{
  const workId = noticeWork(run);
  const { wakeId } = run;
  if (workId === null || wakeId === null) return {};
  return {
    insist_missing: createTool({
      id: "insist_missing",
      description:
        "Insist with everyone who got the notice of this work and did not say whether they confirm, who are in missing. You write one text and code sends it to each person with their name, only while they are still missing. It sends once each time that this work wakes.",
      inputSchema: InsistMissingInputSchema,
      outputSchema: InsistMissingOutputSchema,
      async execute({ text }, context)
      {
        context.abortSignal?.throwIfAborted();
        const { requestContext } = run;
        const kept = await timers.list(workId, requestContext);
        const start = now().getTime();
        let scheduled = 0;
        for (const person of await participants.list(workId, requestContext))
        {
          if (!isMissing(person)) continue;
          const { participantId } = person;
          // The one on its way is enough.
          const onItsWay = kept.some((timer) =>
            timer.sourceId === participantId && timer.status === "PENDING" && insistenceOf(timer) !== null
          );
          if (onItsWay) continue;
          const { created } = await timers.schedule({
            dueAt: new Date(start + scheduled * spacingMs).toISOString(),
            workId,
            personId: null,
            ownerGroupId: null,
            conversationId: null,
            sourceId: participantId,
            context: "A message that insists with one participant could not go out.",
            settings: { requested: true, insistence: text },
            cancelOn: ["PARTICIPANT_REPLY"],
            // The same in every run of one wake, so that a repeated one never sends twice.
            idempotencyKey: `insist-notice:${workId}:${participantId}:${wakeId}`,
          }, requestContext);
          if (created) scheduled += 1;
        }
        return scheduled === 0 ? { scheduled, reason: "NOTHING_TO_SEND" as const } : { scheduled };
      },
    }),
  };
}
