import type { CapabilityHost } from "@agentjarvix/sdk/capability";

const unused = (): never =>
{
  throw new Error("Negotiation does not use this");
};

/** Negotiation only reads the settings of its run: anything that it asked of the base would fail here. */
export const unusedHost: CapabilityHost = {
  name: "negotiation",
  models: unused,
  classifier: unused,
  workersAi: unused,
  tavilyQuota: { reserve: unused, exhaust: unused },
  media: { store: unused },
  environment: {},
  delivery: { deliver: unused },
  data: { read: unused, write: unused, remove: unused },
  participants: { list: unused, replies: unused, sendNotice: unused },
  conversation: { handOver: unused, withTeam: unused, giveBack: unused },
  recipients: { find: unused, openWork: unused, addParticipant: unused },
  timers: {
    schedule: unused,
    cancel: unused,
    list: unused,
    listPending: unused,
    unrequestedDeliveries: unused,
  },
};
