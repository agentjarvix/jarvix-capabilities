import { defineCapability } from "@agentjarvix/sdk/capability";
import { createGiveToSpecialistTool } from "./give-to-specialist.ts";
import { specialistStanding } from "./standing.ts";

export default defineCapability((host) => ({
  tools: (run) => createGiveToSpecialistTool(host, run),
  context: (run) => specialistStanding(host, run),
}));
