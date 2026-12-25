import { defineCapability } from "@agentjarvix/sdk/capability";
import { NegotiationSettingsSchema } from "@agentjarvix/sdk/contract";

/** The base checks each offer against the limits; here, the work's agent only reads what they are. */
export default defineCapability(() => ({
  context: (run) =>
  {
    if (run.kind !== "WORK") return Promise.resolve({});
    const { limits } = NegotiationSettingsSchema.parse(run.settings);
    return Promise.resolve(limits === undefined ? {} : { limits });
  },
}));
