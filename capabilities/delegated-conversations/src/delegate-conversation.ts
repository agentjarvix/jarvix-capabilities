import type { CapabilityHost, CapabilityRun, NamedRecipient } from "@agentjarvix/sdk/capability";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";

/** Whom the person names to be written to: exactly one of a contact card, a telephone or a contact. */
const RecipientInputSchema = z.strictObject({
  contactCard: z.int().nonnegative().nullable().describe(
    "The position, from 0, of a contact card among all the cards this input's messages carry or quote, in order.",
  ),
  phone: z.string().trim().min(1).nullable().describe(
    "A telephone the person wrote, in international format, such as +5511988887777.",
  ),
  contactId: z.string().trim().min(1).nullable().describe(
    "The contactId that find_contacts gave for them, copied exactly.",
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
  reason: z.enum(["NAME_UNKNOWN", "UNREGISTERED", "INDETERMINATE", "WORK_LIMIT", "NOT_ALLOWED"]).nullable(),
  recipientName: z.string().nullable(),
  detail: z.string(),
});
type DelegateConversationResult = z.infer<typeof DelegateConversationResultSchema>;

function indeterminate(detail: string): DelegateConversationResult
{
  return { status: "REFUSED", reason: "INDETERMINATE", recipientName: null, detail };
}

/** Whom the input names, or null when it does not name exactly one. */
function namedRecipient(
  { contactCard, phone, contactId }: z.infer<typeof RecipientInputSchema>,
): NamedRecipient | null
{
  if ([contactCard, phone, contactId].filter((given) => given !== null).length !== 1) return null;
  if (contactCard !== null) return { by: "CARD", position: contactCard };
  if (phone !== null) return { by: "PHONE", phone };
  return contactId === null ? null : { by: "CONTACT", contactId };
}

/** What a turn of a conversation may do: have whom the person names written to. */
export function createDelegateConversationTool(
  { recipients }: Pick<CapabilityHost, "recipients">,
  run: CapabilityRun,
)
{
  if (run.kind !== "CONVERSATION") return {};
  const { requestContext } = run;
  return {
    delegate_conversation: createTool({
      id: "delegate_conversation",
      description:
        "When the person asks you to tell someone something or settle something with them on WhatsApp, such as \"avisa o Heitor que a reunião mudou\": you write to that person for the one you speak for: the business or the requester, as your instructions say. Later you tell the requester the result, or ask what you need. STARTED: the conversation begins right after this reply; say only that you will let them know, never that the message went. REFUSED with NAME_UNKNOWN: ask the person's own name first. UNREGISTERED: that telephone is not on WhatsApp. INDETERMINATE, WORK_LIMIT and NOT_ALLOWED: follow the detail.",
      inputSchema: DelegateConversationInputSchema,
      outputSchema: DelegateConversationResultSchema,
      async execute({ recipient, request }, { abortSignal }): Promise<DelegateConversationResult>
      {
        const signal = abortSignal ?? new AbortController().signal;
        signal.throwIfAborted();
        const named = namedRecipient(recipient);
        if (named === null)
        {
          return indeterminate("Give exactly one of contactCard, phone or contactId. Nothing was started.");
        }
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
