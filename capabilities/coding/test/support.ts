import type {
  CapabilityHost,
  CapabilityRun,
  CapabilitySpecialist,
  JsonObject,
  RuntimeCapability,
} from "@agentjarvix/sdk/capability";
import { RequestContext } from "@mastra/core/request-context";
import { noopObserve } from "@mastra/core/tools";
import { vi } from "vitest";
import coding from "../src/index.ts";

/** The specialist of the base, which only records what it was asked. */
export class Base
{
  readonly standing = vi.fn<CapabilitySpecialist["standing"]>();
  readonly give = vi.fn<CapabilitySpecialist["give"]>();
  readonly capability: RuntimeCapability;

  constructor(specialist?: null)
  {
    const unused = (): never =>
    {
      throw new Error("Coding does not use this");
    };
    this.standing.mockResolvedValue({ asker: "ANYONE", refusal: null });
    this.give.mockResolvedValue({ status: "GIVEN", inLine: false });
    const host: CapabilityHost = {
      name: "coding",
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
      specialist: specialist === null ? null : { standing: this.standing, give: this.give },
    };
    this.capability = coding(host);
  }

  async tools(run: CapabilityRun): Promise<readonly string[]>
  {
    return Object.keys(await this.capability.tools?.(run) ?? {});
  }

  async call(run: CapabilityRun, input: JsonObject, abortSignal?: AbortSignal): Promise<unknown>
  {
    const tool = (await this.capability.tools?.(run))?.["give_to_specialist"];
    if (tool === undefined || !("execute" in tool) || tool.execute === undefined) throw new Error("No tool");
    return await tool.execute(input, {
      requestContext: run.requestContext,
      observe: noopObserve,
      ...(abortSignal === undefined ? {} : { abortSignal }),
    });
  }
}

export function runOf(kind: CapabilityRun["kind"], settings: JsonObject = {}): CapabilityRun
{
  return {
    kind,
    scope: "PRIVATE",
    ownConversation: true,
    identifiedSpeaker: false,
    agentId: "019b0000-0000-7000-8000-00000000000c",
    personId: "019b0000-0000-7000-8000-000000000001",
    externalPersonId: null,
    owner: kind === "WORK"
      ? { workId: "019b0000-0000-7000-8000-00000000000a" }
      : { conversationId: "019b0000-0000-7000-8000-000000000004" },
    workCapability: null,
    wakeId: null,
    locale: "pt-BR",
    timeZone: "America/Sao_Paulo",
    timerBinding: null,
    settings,
    requestContext: new RequestContext(),
  };
}
