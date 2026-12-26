import type { CapabilityHost, CapabilityRun, ReachableContact } from "@agentjarvix/sdk/capability";
import type { RequestContext } from "@mastra/core/request-context";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";

/** Whom find_contacts showed the model in this run, over all its calls, in order: an index is the position. */
const foundContactsKey = "delegated-conversations.found-contacts";
const FoundContactIdsSchema = z.array(z.string()).readonly();

const FindContactsInputSchema = z.strictObject({
  name: z.string().trim().min(1).describe("The name the person used, or part of it."),
});
const FindContactsOutputSchema = z.strictObject({
  contacts: z.array(z.strictObject({
    index: z.int().nonnegative(),
    name: z.string(),
    workGoal: z.string().optional(),
  })).readonly(),
});

function foundContacts(requestContext: RequestContext): readonly string[]
{
  return FoundContactIdsSchema.parse(requestContext.get(foundContactsKey) ?? []);
}

/** Whom find_contacts gave this index in this run. */
export function foundContact(index: number | null, requestContext: RequestContext): string | undefined
{
  return foundContacts(requestContext)[index ?? -1];
}

function listed({ name, workGoal }: ReachableContact, index: number)
{
  return { index, name, ...(workGoal === null ? {} : { workGoal }) };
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
        `Find whom the person can have written to, by name: a participant of one of their pieces of work, with its goal, or a member of one of their groups. Use its index as the contact of ${user}. When nobody matches, or more than one could be meant, ask the person which one, or for a contact card or a number.`,
      inputSchema: FindContactsInputSchema,
      outputSchema: FindContactsOutputSchema,
      async execute({ name }, { abortSignal })
      {
        abortSignal?.throwIfAborted();
        const found = await recipients.find(name, requestContext);
        // A search for the next person keeps the indexes of the ones before it.
        const before = foundContacts(requestContext);
        requestContext.set(foundContactsKey, [...before, ...found.map(({ contactId }) => contactId)]);
        return { contacts: found.map((contact, position) => listed(contact, before.length + position)) };
      },
    }),
  };
}
