import { defineCapability } from "@agentjarvix/sdk/capability";
import { z } from "zod";

/** The same field as the manifest's settings. */
const NegotiationSettingsSchema = z.strictObject({
  limits: z.string().max(4_000).regex(/\S/u).optional(),
});

/** The base checks each offer against the limits; here, the work's agent only reads what they are. */
export default defineCapability(() => ({
  context: (run) =>
  {
    if (run.kind !== "WORK") return Promise.resolve({});
    const { limits } = NegotiationSettingsSchema.parse(run.settings);
    return Promise.resolve(limits === undefined ? {} : { limits });
  },
}));
