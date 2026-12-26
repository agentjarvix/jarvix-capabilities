import { defineCapability } from "@agentjarvix/sdk/capability";
import { createDelegateConversationTool } from "./delegate-conversation.ts";
import { createFindContactsTool } from "./find-contacts.ts";
import { createNoReplyTool, wakeDelegations } from "./no-reply.ts";
import { createParticipantTool } from "./participant.ts";

export default defineCapability((host) => ({
  tools: (run) => ({
    ...createFindContactsTool(host, run),
    ...createDelegateConversationTool(host, run),
    ...createParticipantTool(host, run),
    ...createNoReplyTool(host, run),
  }),
  deliverTimers: (due) => Promise.resolve(wakeDelegations(due)),
}));
