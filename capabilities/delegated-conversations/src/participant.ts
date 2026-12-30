import type { CapabilityHost, CapabilityRun, NewParticipant } from "@agentjarvix/sdk/capability";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";

const AddParticipantInputSchema = z.strictObject({
  cardReference: z.string().trim().min(1).nullable().describe(
    "The reference of a contact card that this work shows, or the contactReference a tool gave, copied exactly; null when you give phone or contactId.",
  ),
  phone: z.string().trim().min(1).nullable().describe(
    "A telephone in international format, such as +5511988887777, exactly as a message or a tool gave it; null when you give cardReference or contactId.",
  ),
  contactId: z.string().trim().min(1).nullable().describe(
    "The contactId that find_contacts gave for them, copied exactly; null when you give cardReference or phone.",
  ),
  name: z.string().trim().min(1).nullable().describe("How whoever named them calls them, or null."),
  externalPersonId: z.string().trim().min(1).nullable().describe(
    "The id that a tool of the application gave for them, copied exactly; null when no tool gave one.",
  ),
});
const AddParticipantOutputSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("ADDED"), participantReference: z.string() }),
  z.strictObject({
    status: z.literal("REFUSED"),
    reason: z.enum(["NAME_UNKNOWN", "UNREGISTERED", "INDETERMINATE", "WORK_LIMIT", "NOT_ALLOWED"]),
    detail: z.string(),
  }),
]);

/** Whom the input names, or null when it does not name exactly one. */
function namedContact(
  { cardReference, phone, contactId }: z.infer<typeof AddParticipantInputSchema>,
): NewParticipant["contact"] | null
{
  if ([cardReference, phone, contactId].filter((given) => given !== null).length !== 1) return null;
  if (cardReference !== null) return { cardReference };
  if (phone !== null) return { phone };
  return contactId === null ? null : { contactId };
}

/** What a run of any work may do: bring in someone new, whom the base's own tool then writes to. */
export function createParticipantTool(
  { recipients }: Pick<CapabilityHost, "recipients">,
  run: CapabilityRun,
)
{
  if (run.kind !== "WORK") return {};
  return {
    add_participant: createTool({
      id: "add_participant",
      description:
        "Add to this work someone it has to talk with and who does not take part in it yet, such as a provider that a tool found, a contact that the person or a participant gave, or someone that find_contacts showed. Give exactly one of cardReference, phone and contactId, and never a contact that no message or tool gave you. ADDED gives the participantReference: nothing was sent yet, so write to them with work_contact_participant. REFUSED: follow the detail.",
      inputSchema: AddParticipantInputSchema,
      outputSchema: AddParticipantOutputSchema,
      async execute(input, { abortSignal })
      {
        abortSignal?.throwIfAborted();
        const contact = namedContact(input);
        if (contact === null)
        {
          return {
            status: "REFUSED" as const,
            reason: "INDETERMINATE" as const,
            detail: "Give exactly one of cardReference, phone and contactId. Nobody was added.",
          };
        }
        const { name, externalPersonId } = input;
        const added = await recipients.addParticipant(
          { contact, name, externalPersonId },
          run.requestContext,
        );
        return added.status === "ADDED"
          ? { status: added.status, participantReference: added.reference }
          : { status: added.status, reason: added.reason, detail: added.detail };
      },
    }),
  };
}
