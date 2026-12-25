import { defineCapability } from "@agentjarvix/sdk/capability";
import { createDelegateConversationTools } from "./delegate-conversation.ts";
import { createNoReplyTool, wakeDelegations } from "./no-reply.ts";
import { createParticipantTool } from "./participant.ts";

export default defineCapability((host) => ({
  tools: (run) => ({
    ...createDelegateConversationTools(host, run),
    ...createParticipantTool(host, run),
    ...createNoReplyTool(host, run),
  }),
  deliverTimers: (due) => Promise.resolve(wakeDelegations(due)),
}));
