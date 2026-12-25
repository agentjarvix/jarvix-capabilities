import type { CapabilityConversations, CapabilityRun, JsonObject } from "@agentjarvix/sdk/capability";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { handoverSettings } from "./handover-settings.ts";

/** The conversations of this turn's list, in the order the model saw them: its index is the position. */
export const withTeamIndexKey = "human-handover.with-team";
const WithTeamIndexSchema = z.array(z.string()).readonly();

const GiveBackInputSchema = z.strictObject({
  index: z.int().nonnegative().describe(
    "The index of the conversation in this turn's conversationsWithTeam list.",
  ),
});
const GiveBackOutputSchema = z.strictObject({
  returned: z.boolean(),
  reason: z.enum(["UNKNOWN_INDEX", "NOT_WITH_TEAM"]).optional(),
});

/**
 * Only someone whom the application named, when it lets them, and only in private: the list has the names of other
 * people.
 */
function mayReturn(run: CapabilityRun): boolean
{
  if (run.kind !== "CONVERSATION" || run.scope !== "PRIVATE") return false;
  const { answerers, teamMayReturn } = handoverSettings(run);
  return teamMayReturn && answerers.some((person) =>
    "externalPersonId" in person
      ? person.externalPersonId === run.externalPersonId
      : person.personId === run.personId
  );
}

/** List the conversations that the team has and retain their order, so that a later return resolves against it. */
export async function conversationsWithTeam(
  conversation: Pick<CapabilityConversations, "withTeam">,
  run: CapabilityRun,
): Promise<JsonObject>
{
  if (!mayReturn(run)) return {};
  const listed = await conversation.withTeam(run.requestContext);
  run.requestContext.set(withTeamIndexKey, listed.map(({ conversationId }) => conversationId));
  return { conversationsWithTeam: listed.map(({ name }, index) => ({ index, name })) };
}

export function createGiveBackTool(
  conversation: Pick<CapabilityConversations, "giveBack">,
  run: CapabilityRun,
)
{
  if (!mayReturn(run)) return {};
  return {
    give_back: createTool({
      id: "give_back",
      description:
        "Answer again in a conversation that the team has, when the person of this turn says that you may, by its index in this turn's conversationsWithTeam list. You answer there from the next message on. An index outside the list, or a conversation that the team no longer has, changes nothing.",
      inputSchema: GiveBackInputSchema,
      outputSchema: GiveBackOutputSchema,
      async execute({ index }, { abortSignal })
      {
        abortSignal?.throwIfAborted();
        const conversationId =
          WithTeamIndexSchema.parse(run.requestContext.get(withTeamIndexKey) ?? [])[index];
        if (conversationId === undefined) return { returned: false, reason: "UNKNOWN_INDEX" as const };
        return await conversation.giveBack(conversationId, run.requestContext)
          ? { returned: true }
          : { returned: false, reason: "NOT_WITH_TEAM" as const };
      },
    }),
  };
}
