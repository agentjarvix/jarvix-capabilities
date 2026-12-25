import type {
  CapabilityHost,
  CapabilityParticipant,
  CapabilityRecipients,
  CapabilityRun,
  CapabilityTimer,
  JsonObject,
  RuntimeCapability,
} from "@agentjarvix/sdk/capability";
import { RequestContext } from "@mastra/core/request-context";
import { noopObserve } from "@mastra/core/tools";
import { vi } from "vitest";
import delegatedConversations from "../src/index.ts";

export const workId = "019b0000-0000-7000-8000-00000000000a";
export const conversationId = "019b0000-0000-7000-8000-000000000004";

/** Recipients, participants and timers as the base keeps them, in memory. */
export class Base
{
  readonly timers: CapabilityTimer[] = [];
  readonly find = vi.fn<CapabilityRecipients["find"]>();
  readonly openWork = vi.fn<CapabilityRecipients["openWork"]>();
  readonly addParticipant = vi.fn<CapabilityRecipients["addParticipant"]>();
  readonly capability: RuntimeCapability;

  constructor(status: CapabilityParticipant["status"] = "CONTACTED")
  {
    const unused = (): never =>
    {
      throw new Error("Delegated Conversations does not use this");
    };
    const participant: CapabilityParticipant = {
      participantId: "participant-1",
      personId: "person-1",
      reference: "P1",
      name: "Heitor",
      status,
      outcome: null,
      answer: null,
    };
    const host: CapabilityHost = {
      name: "delegated-conversations",
      models: unused,
      classifier: unused,
      workersAi: unused,
      tavilyQuota: { reserve: unused, exhaust: unused },
      media: { store: unused },
      environment: {},
      delivery: { deliver: unused },
      data: { read: unused, write: unused, remove: unused },
      participants: { list: () => Promise.resolve([participant]), replies: unused, sendNotice: unused },
      conversation: { handOver: unused, withTeam: unused, giveBack: unused },
      recipients: { find: this.find, openWork: this.openWork, addParticipant: this.addParticipant },
      timers: {
        schedule: (request) =>
        {
          const kept = this.timers.find(({ idempotencyKey }) => idempotencyKey === request.idempotencyKey);
          if (kept !== undefined) return Promise.resolve({ timer: kept, created: false });
          const timer: CapabilityTimer = {
            ...request,
            timerId: `timer-${String(this.timers.length + 1)}`,
            attempts: 0,
            createdAt: new Date().toISOString(),
            status: "PENDING",
          };
          this.timers.push(timer);
          return Promise.resolve({ timer, created: true });
        },
        cancel: unused,
        list: unused,
        listPending: unused,
        unrequestedDeliveries: unused,
      },
    };
    this.capability = delegatedConversations(host);
  }

  async tools(run: CapabilityRun): Promise<readonly string[]>
  {
    return Object.keys(await this.capability.tools?.(run) ?? {});
  }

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
    personId: "019b0000-0000-7000-8000-000000000001",
    externalPersonId: null,
    owner: { conversationId },
    workCapability: null,
    wakeId: null,
    locale: "pt-BR",
    timeZone: "America/Sao_Paulo",
    timerBinding: null,
    settings: {},
    requestContext: new RequestContext(),
    ...change,
  };
}

/** A run of a delegation, or of any other work when the capability that opened it is given. */
export function workRun(workCapability: string | null = "delegated-conversations"): CapabilityRun
{
  return conversationRun({ kind: "WORK", owner: { workId }, workCapability });
}
