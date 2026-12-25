import type {
  CapabilityConversations,
  CapabilityHost,
  CapabilityRun,
  JsonObject,
  RuntimeCapability,
} from "@agentjarvix/sdk/capability";
import { RequestContext } from "@mastra/core/request-context";
import { noopObserve } from "@mastra/core/tools";
import { vi } from "vitest";
import humanHandover from "../src/index.ts";

/** The conversations of the base, which only record what they were asked. */
export class Base
{
  readonly handOver = vi.fn<CapabilityConversations["handOver"]>();
  readonly withTeam = vi.fn<CapabilityConversations["withTeam"]>();
  readonly giveBack = vi.fn<CapabilityConversations["giveBack"]>();
  readonly capability: RuntimeCapability;

  constructor()
  {
    const unused = (): never =>
    {
      throw new Error("Human Handover does not use this");
    };
    const host: CapabilityHost = {
      name: "human-handover",
      models: unused,
      classifier: unused,
      workersAi: unused,
      tavilyQuota: { reserve: unused, exhaust: unused },
      media: { store: unused },
      environment: {},
      delivery: { deliver: unused },
      data: { read: unused, write: unused, remove: unused },
      participants: { list: unused, replies: unused, sendNotice: unused },
      conversation: { handOver: this.handOver, withTeam: this.withTeam, giveBack: this.giveBack },
      recipients: { find: unused, openWork: unused, addParticipant: unused },
      timers: {
        schedule: unused,
        cancel: unused,
        list: unused,
        listPending: unused,
        unrequestedDeliveries: unused,
      },
    };
    this.capability = humanHandover(host);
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
    owner: { conversationId: "019b0000-0000-7000-8000-000000000004" },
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
