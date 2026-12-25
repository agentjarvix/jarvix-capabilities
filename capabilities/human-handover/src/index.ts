import { defineCapability } from "@agentjarvix/sdk/capability";
import { conversationsWithTeam, createGiveBackTool } from "./give-back.ts";
import { createHandOverTool } from "./hand-over.ts";

export default defineCapability(({ conversation }) => ({
  tools: (run) => ({ ...createHandOverTool(conversation, run), ...createGiveBackTool(conversation, run) }),
  context: (run) => conversationsWithTeam(conversation, run),
}));
