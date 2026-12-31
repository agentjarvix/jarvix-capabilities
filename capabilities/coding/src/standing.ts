import type { CapabilityHost, CapabilityRun, JsonObject } from "@agentjarvix/sdk/capability";
import { codingRules, mayAsk, notAllowed } from "./coding-settings.ts";

/**
 * Whether the person of this turn could have something given to the specialist now, so that a refusal is told at once,
 * before any work is opened. Without a specialist it says nothing, and the instructions do not apply.
 */
export async function specialistStanding(
  { specialist }: Pick<CapabilityHost, "specialist">,
  run: CapabilityRun,
): Promise<JsonObject>
{
  if (run.kind !== "CONVERSATION" || !specialist) return {};
  const { whoMayAsk, limits } = codingRules(run);
  const { asker, refusal } = await specialist.standing(limits, run.requestContext);
  const refused = mayAsk(whoMayAsk, asker) ? refusal : notAllowed;
  if (refused === null) return { specialist: { available: true } };
  const { detail, reason, until } = refused;
  return { specialist: { available: false, reason, until, detail } };
}
