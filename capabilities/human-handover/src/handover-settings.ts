import type { CapabilityRun } from "@agentjarvix/sdk/capability";
import { type PersonReference, PersonReferenceSchema } from "@agentjarvix/sdk/contract";
import { z } from "zod";

/** The application's rule. When a conversation is passed, and to whom of these, is in its own instructions. */
const HandoverSettingsSchema = z.strictObject({
  answerers: z.array(PersonReferenceSchema).readonly().default([]),
  teamMayReturn: z.boolean().default(false),
  validOutsideHours: z.boolean().default(false),
});
export type HandoverSettings = z.infer<typeof HandoverSettingsSchema>;

export function handoverSettings({ settings }: Pick<CapabilityRun, "settings">): HandoverSettings
{
  return HandoverSettingsSchema.parse(settings);
}

/** The id by which the application named them, which its instructions use too. */
export function namedId(person: PersonReference): string
{
  return "externalPersonId" in person ? person.externalPersonId : person.personId;
}
