import { defineCapability } from "@agentjarvix/sdk/capability";
import { createInsistenceTools } from "./insist-missing.ts";
import { deliverNotices } from "./notice-delivery.ts";
import { readAnswer } from "./notice-reply.ts";
import { noticeContext } from "./notice.ts";
import { createNoticeTools } from "./send-notice.ts";

export default defineCapability((host) => ({
  tools: (run) => ({ ...createNoticeTools(host, run), ...createInsistenceTools(host, run) }),
  context: (run) => noticeContext(host, run),
  deliverTimers: (due, run, signal) => deliverNotices(host, due, run, signal),
  onParticipantReply: (reply, run, signal) => readAnswer(host, reply, run, signal),
}));
