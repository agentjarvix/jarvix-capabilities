import type { CapabilityRun, SpecialistLimits, SpecialistStanding } from "@agentjarvix/sdk/capability";
import { z } from "zod";

const CodingSettingsSchema = z.strictObject({
  whoMayAsk: z.enum(["anyone", "team", "owner"]).default("anyone"),
  perPersonInDay: z.int().min(1).default(3),
  busyInWindow: z.int().min(1).default(3),
  busyWindowMinutes: z.int().min(1).default(60),
  atOnceInTenant: z.int().min(1).default(3),
  timeLimitSeconds: z.int().min(60).default(3600),
});
type CodingSettings = z.infer<typeof CodingSettingsSchema>;

export interface CodingRules
{
  readonly whoMayAsk: CodingSettings["whoMayAsk"];
  readonly limits: SpecialistLimits;
}

export function codingRules({ settings }: Pick<CapabilityRun, "settings">): CodingRules
{
  const { whoMayAsk, ...limits } = CodingSettingsSchema.parse(settings);
  return { whoMayAsk, limits };
}

/** An owner is of the team too. */
export function mayAsk(whoMayAsk: CodingRules["whoMayAsk"], asker: SpecialistStanding["asker"]): boolean
{
  return whoMayAsk === "anyone" || asker === "OWNER" || (whoMayAsk === "team" && asker === "TEAM");
}

/** What the model reads when the person is not of those who may ask. */
export const notAllowed = {
  status: "REFUSED",
  reason: "NOT_ALLOWED",
  until: null,
  detail:
    "This person may not ask for this, and nothing was started. Tell them that you can't do it for them.",
} as const;
