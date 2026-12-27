import type { CapabilityHost, CapabilityRun, ReachableContact } from "@agentjarvix/sdk/capability";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";

const FindContactsInputSchema = z.strictObject({
  name: z.string().trim().min(1).describe("The name the person used, or part of it."),
});
const FindContactsOutputSchema = z.strictObject({
  contacts: z.array(z.strictObject({
    contactId: z.string(),
    personReference: z.string(),
    name: z.string(),
    workGoal: z.string().optional(),
  })).readonly(),
});

function listed({ contactId, name, personReference, workGoal }: ReachableContact)
{
  return { contactId, personReference, name, ...(workGoal === null ? {} : { workGoal }) };
}

/** What a turn of a conversation and a run of any work may do: find whom the person can have written to. */
export function createFindContactsTool(
  { recipients }: Pick<CapabilityHost, "recipients">,
  { kind, requestContext }: CapabilityRun,
)
{
  if (kind !== "CONVERSATION" && kind !== "WORK") return {};
  const user = kind === "WORK" ? "add_participant" : "delegate_conversation";
  return {
    find_contacts: createTool({
      id: "find_contacts",
      description:
        `Find whom the person can have written to, by name: a participant of one of their pieces of work, with its goal, or a member of one of their groups. Give their contactId, copied exactly, to ${user}; it stays theirs, and never goes in a message. Give its personReference as a reminder's targetReference for a WHEN_TALKING alert, when the person wants to be reminded when they talk to them, or as its assigneeId to assign a Group Reminder to that member; never contactId for either. When nobody matches, or more than one could be meant, ask the person which one, or for a contact card or a number.`,
      inputSchema: FindContactsInputSchema,
      outputSchema: FindContactsOutputSchema,
      async execute({ name }, { abortSignal })
      {
        abortSignal?.throwIfAborted();
        const found = await recipients.find(name, requestContext);
        return { contacts: found.map(listed) };
      },
    }),
  };
}
