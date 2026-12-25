import type {
  CapabilityHost,
  CapabilityRun,
  NamedRecipient,
  ReachableContact,
} from "@agentjarvix/sdk/capability";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";

/** Whom find_contacts showed the model in this run, in order: its index is the position. */
export const foundContactsKey = "delegated-conversations.found-contacts";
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

/** Whom the person names to be written to: exactly one of a contact card, a telephone or a contact. */
const RecipientInputSchema = z.strictObject({
  contactCard: z.int().nonnegative().nullable().describe(
    "The position, from 0, of a contact card among all the cards this input's messages carry or quote, in order.",
  ),
  phone: z.string().trim().min(1).nullable().describe(
    "A telephone the person wrote, in international format, such as +5511988887777.",
  ),
  contact: z.int().nonnegative().nullable().describe(
    "An index find_contacts returned in this same message; an index from an earlier message no longer exists.",
  ),
});

const DelegateConversationInputSchema = z.strictObject({
  recipient: RecipientInputSchema.describe("Exactly one of the three, the others null."),
  request: z.string().trim().min(1).describe(
    "What to tell or settle with this person, in the requester's terms, and what the requester authorized: never more than they asked.",
  ),
});
const DelegateConversationResultSchema = z.strictObject({
  status: z.enum(["STARTED", "REFUSED"]),
  reason: z.enum(["NAME_UNKNOWN", "UNREGISTERED", "INDETERMINATE", "WORK_LIMIT"]).nullable(),
  recipientName: z.string().nullable(),
  detail: z.string(),
});
type DelegateConversationResult = z.infer<typeof DelegateConversationResultSchema>;

function indeterminate(detail: string): DelegateConversationResult
{
  return { status: "REFUSED", reason: "INDETERMINATE", recipientName: null, detail };
}

function listed({ name, workGoal }: ReachableContact, index: number)
{
  return { index, name, ...(workGoal === null ? {} : { workGoal }) };
}

/** Whom the input names, or why it names nobody. */
function namedRecipient(
  { contactCard, phone, contact }: z.infer<typeof RecipientInputSchema>,
  { requestContext }: CapabilityRun,
): NamedRecipient | string
{
  if ([contactCard, phone, contact].filter((given) => given !== null).length !== 1)
  {
    return "Give exactly one of contactCard, phone or contact. Nothing was started.";
  }
  if (contactCard !== null) return { by: "CARD", position: contactCard };
  if (phone !== null) return { by: "PHONE", phone };
  const contactId = FoundContactIdsSchema.parse(requestContext.get(foundContactsKey) ?? [])[contact ?? -1];
  return contactId === undefined
    ? "That index is none of find_contacts' results in this message: indexes start over with each message. Call find_contacts now and use its index. Nothing was started."
    : { by: "CONTACT", contactId };
}

/** What a turn of a conversation may do: find whom the person names, and have them written to. */
export function createDelegateConversationTools(
  { recipients }: Pick<CapabilityHost, "recipients">,
  run: CapabilityRun,
)
{
  if (run.kind !== "CONVERSATION") return {};
  const { requestContext } = run;
  return {
    find_contacts: createTool({
      id: "find_contacts",
      description:
        "Find whom the person can have written to, by name: a participant of one of their pieces of work, with its goal, or a member of one of their groups. Use its index as the contact of delegate_conversation. When nobody matches, or more than one could be meant, ask the person which one, or for a contact card or a number.",
      inputSchema: FindContactsInputSchema,
      outputSchema: FindContactsOutputSchema,
      async execute({ name }, { abortSignal })
      {
        abortSignal?.throwIfAborted();
        const found = await recipients.find(name, requestContext);
        requestContext.set(foundContactsKey, found.map(({ contactId }) => contactId));
        return { contacts: found.map(listed) };
      },
    }),
    delegate_conversation: createTool({
      id: "delegate_conversation",
      description:
        "When the person asks you to tell someone something or settle something with them on WhatsApp, such as \"avisa o Heitor que a reunião mudou\": you write to that person as the requester's assistant and later tell the requester the result or ask what you need. STARTED: the conversation begins right after this reply; say only that you will let them know, never that the message went. REFUSED with NAME_UNKNOWN: ask the person's own name first. UNREGISTERED: that telephone is not on WhatsApp. INDETERMINATE and WORK_LIMIT: follow the detail.",
      inputSchema: DelegateConversationInputSchema,
      outputSchema: DelegateConversationResultSchema,
      async execute({ recipient, request }, { abortSignal }): Promise<DelegateConversationResult>
      {
        const signal = abortSignal ?? new AbortController().signal;
        signal.throwIfAborted();
        const named = namedRecipient(recipient, run);
        if (typeof named === "string") return indeterminate(named);
        const opened = await recipients.openWork({ recipient: named, goal: request }, requestContext, signal);
        if (opened.status === "REFUSED") return opened;
        return {
          status: "STARTED",
          reason: null,
          recipientName: opened.recipientName,
          detail:
            "You write to this person after this reply, and tell the requester the result or a question.",
        };
      },
    }),
  };
}
