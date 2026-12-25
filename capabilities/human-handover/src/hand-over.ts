import type { CapabilityConversations, CapabilityRun } from "@agentjarvix/sdk/capability";
import type { PersonReference } from "@agentjarvix/sdk/contract";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { handoverSettings, namedId } from "./handover-settings.ts";

const HandOverInputSchema = z.strictObject({
  summary: z.string().trim().min(1).describe(
    "What whoever answers reads: who the person is, what they need, what was already said or tried, and what is missing.",
  ),
  answerers: z.array(z.string()).min(1).nullable().describe(
    "Only when your instructions say who receives this conversation: their ids, exactly as the instructions give them, in the order to try them. Otherwise null.",
  ),
});
const HandOverOutputSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("PASSED"),
    answererName: z.string().nullable(),
    sendsAt: z.string().nullable(),
  }),
  z.strictObject({
    status: z.literal("REFUSED"),
    reason: z.enum(["NO_ANSWERER", "UNKNOWN_ANSWERER"]),
    detail: z.string(),
  }),
]);
type HandOverOutput = z.infer<typeof HandOverOutputSchema>;

/** Passes this conversation, only to whom the application named. Without anyone there is no tool. */
export function createHandOverTool(
  conversation: Pick<CapabilityConversations, "handOver">,
  run: CapabilityRun,
)
{
  if (run.kind !== "CONVERSATION") return {};
  const { answerers, validOutsideHours } = handoverSettings(run);
  if (answerers.length === 0) return {};
  const named = new Map<string, PersonReference>(answerers.map((person) => [namedId(person), person]));
  return {
    hand_over: createTool({
      id: "hand_over",
      description:
        "Pass this conversation to someone of the team, who gets your summary in a message. You stay quiet in it until it is returned. PASSED: it is passed together with this reply, so tell the person now. sendsAt says when the team gets the summary, or null when it goes out now. REFUSED: nothing was passed, so follow the detail.",
      inputSchema: HandOverInputSchema,
      outputSchema: HandOverOutputSchema,
      async execute({ summary, answerers: chosen }, { abortSignal }): Promise<HandOverOutput>
      {
        const signal = abortSignal ?? new AbortController().signal;
        signal.throwIfAborted();
        const unknown = chosen?.filter((id) => !named.has(id)) ?? [];
        if (unknown.length > 0)
        {
          return {
            status: "REFUSED",
            reason: "UNKNOWN_ANSWERER",
            detail: `Nobody who may answer has the id ${unknown.join(", ")}. Nothing was passed. Valid ids: ${
              [...named.keys()].join(", ")
            }.`,
          };
        }
        return await conversation.handOver(
          {
            summary,
            answerers: chosen?.flatMap((id) => named.get(id) ?? []) ?? answerers,
            validOutsideHours,
          },
          run.requestContext,
          signal,
        );
      },
    }),
  };
}
