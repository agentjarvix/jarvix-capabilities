import { defineCapability } from "@agentjarvix/sdk/capability";
import { deliverFollowUps } from "./follow-up-delivery.ts";
import {
  createCaseFollowUpTools,
  createCheckInTool,
  idleCheckGuard,
  insist,
  workBinding,
} from "./follow-up-scheduling.ts";
import { createFollowUpTools, followUpContext } from "./follow-up-turn.ts";

export default defineCapability(({ timers, data, delivery, participants }) => ({
  tools: (run) =>
  {
    if (run.kind === "CONVERSATION")
    {
      return { ...createFollowUpTools(timers, data, run), ...createCheckInTool(timers, data, run) };
    }
    return workBinding(run) === null ? {} : createCaseFollowUpTools(timers, run);
  },
  context: (run) => followUpContext(timers, data, run),
  beforeWait: (run) => idleCheckGuard(timers, run),
  beforeSend: (send, run) => insist(timers, send, run),
  // The application only sends what deserves attention, and its own instructions say what to do about it.
  onFact: ({ fact }) => Promise.resolve({ action: "START_WORK", goal: `Follow up: ${fact}` }),
  deliverTimers: (due, run, signal) => deliverFollowUps({ timers, delivery, participants }, due, run, signal),
}));
