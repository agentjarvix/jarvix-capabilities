import type {
  CapabilityDelivery,
  CapabilityHost,
  CapabilityParticipant,
  CapabilityRun,
  CapabilityTimer,
  CapabilityTimerRequest,
  JsonObject,
  RuntimeCapability,
} from "@agentjarvix/sdk/capability";
import { RequestContext } from "@mastra/core/request-context";
import { noopObserve } from "@mastra/core/tools";
import { vi } from "vitest";
import followUp from "../src/index.ts";

export const personId = "019b0000-0000-7000-8000-000000000001";
export const groupId = "019b0000-0000-7000-8000-000000000003";
export const conversationId = "019b0000-0000-7000-8000-000000000004";
export const caseId = "019b0000-0000-7000-8000-00000000000a";

/** Timers and data as the base keeps them, in memory: a repeated key returns the timer already scheduled. */
export class Base
{
  readonly timers: CapabilityTimer[] = [];
  readonly stored = new Map<string, string>();
  readonly unrequested: string[] = [];
  people: CapabilityParticipant[] = [];
  readonly deliver = vi.fn<CapabilityDelivery["deliver"]>();
  readonly capability: RuntimeCapability;

  constructor()
  {
    const unused = (): never =>
    {
      throw new Error("Follow-up does not use this");
    };
    const host: CapabilityHost = {
      name: "follow-up",
      models: unused,
      classifier: unused,
      participants: { list: () => Promise.resolve(this.people), replies: unused, sendNotice: unused },
      workersAi: unused,
      conversation: { handOver: unused, withTeam: unused, giveBack: unused },
      recipients: { find: unused, openWork: unused, addParticipant: unused },
      tavilyQuota: { reserve: unused, exhaust: unused },
      media: { store: unused },
      environment: {},
      delivery: { deliver: this.deliver },
      data: {
        read: (key, owner) =>
          Promise.resolve(JSON.parse(this.stored.get(JSON.stringify([key, owner])) ?? "null")),
        write: (key, owner, data) =>
        {
          this.stored.set(JSON.stringify([key, owner]), JSON.stringify(data));
          return Promise.resolve();
        },
        remove: unused,
      },
      timers: {
        schedule: (request) =>
        {
          const kept = this.timers.find((timer) => timer.idempotencyKey === request.idempotencyKey);
          if (kept !== undefined) return Promise.resolve({ timer: kept, created: false });
          const timer = this.add(request);
          return Promise.resolve({ timer, created: true });
        },
        cancel: (timerId) => Promise.resolve(this.end(timerId, "CANCELLED")),
        list: (workId) => Promise.resolve(this.timers.filter((timer) => timer.workId === workId)),
        listPending: (audience, limit) =>
          Promise.resolve(
            this.timers.filter((timer) =>
              timer.status === "PENDING" && timer.personId === audience.personId
              && timer.ownerGroupId === audience.ownerGroupId
            ).slice(0, limit),
          ),
        unrequestedDeliveries: () => Promise.resolve(this.unrequested),
      },
    };
    this.capability = followUp(host);
  }

  add(request: Partial<CapabilityTimerRequest>): CapabilityTimer
  {
    const timer: CapabilityTimer = {
      timerId: `019b0000-0000-7000-8000-0000000002${String(this.timers.length).padStart(2, "0")}`,
      attempts: 0,
      createdAt: "2026-11-30T12:00:00Z",
      status: "PENDING",
      dueAt: "2026-12-01T12:00:00Z",
      workId: null,
      personId,
      ownerGroupId: null,
      conversationId: null,
      sourceId: null,
      context: "Ask how the appointment went",
      settings: { source: "CHECK_IN", requested: false, relevance: 0.5, subject: "consulta" },
      cancelOn: [],
      idempotencyKey: `key-${String(this.timers.length)}`,
      ...request,
    };
    this.timers.push(timer);
    return timer;
  }

  end(timerId: string, status: CapabilityTimer["status"]): boolean
  {
    const index = this.timers.findIndex((timer) => timer.timerId === timerId && timer.status === "PENDING");
    const timer = this.timers[index];
    if (timer === undefined) return false;
    this.timers[index] = { ...timer, status };
    return true;
  }

  /** Calls one of the tools the capability joins to a run. */
  async call(run: CapabilityRun, name: string, input: JsonObject): Promise<unknown>
  {
    const tool = (await this.capability.tools?.(run))?.[name];
    if (tool === undefined || !("execute" in tool) || tool.execute === undefined)
    {
      throw new Error(`No tool ${name}`);
    }
    return await tool.execute(input, { requestContext: run.requestContext, observe: noopObserve });
  }
}

export function conversationRun(change: Partial<CapabilityRun> = {}): CapabilityRun
{
  return {
    kind: "CONVERSATION",
    scope: "PRIVATE",
    ownConversation: true,
    identifiedSpeaker: false,
    tenantId: "019b0000-0000-7000-8000-00000000000c",
    personId,
    externalPersonId: null,
    owner: { conversationId },
    workCapability: null,
    wakeId: null,
    locale: "pt-BR",
    timeZone: "America/Sao_Paulo",
    timerBinding: { personId, ownerGroupId: null, conversationId: null, work: null, operationId: "turn" },
    settings: {},
    requestContext: new RequestContext(),
    ...change,
  };
}

export function groupRun(speaker: string | null = personId): CapabilityRun
{
  return conversationRun({
    scope: "GROUP",
    ownConversation: false,
    identifiedSpeaker: speaker !== null,
    personId: speaker,
    timerBinding: speaker === null
      ? null
      : { personId: null, ownerGroupId: groupId, conversationId, work: null, operationId: "turn" },
  });
}

export function caseRun(
  operationId = "operation:0",
  change: Partial<CapabilityRun> = {},
  revision = "3",
): CapabilityRun
{
  return conversationRun({
    kind: "WORK",
    owner: { workId: caseId },
    timerBinding: {
      personId,
      ownerGroupId: null,
      conversationId: null,
      work: { workId: caseId, revision },
      operationId,
    },
    ...change,
  });
}
