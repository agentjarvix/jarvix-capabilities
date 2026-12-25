import type {
  CapabilityHost,
  CapabilityParticipant,
  CapabilityParticipants,
  CapabilityRun,
  CapabilityTimer,
  JsonObject,
  NoticeDelivery,
  RuntimeCapability,
  TimerResult,
} from "@agentjarvix/sdk/capability";
import { Classifier } from "@mastra/core/classifier";
import { RequestContext } from "@mastra/core/request-context";
import { noopObserve } from "@mastra/core/tools";
import { vi } from "vitest";
import noticeWithConfirmation from "../src/index.ts";

export const workId = "019b0000-0000-7000-8000-00000000000a";
export const conversationId = "019b0000-0000-7000-8000-000000000004";

/** What the simulated decision model picks; REFUSAL is a model that declines to answer. */
export type Picked = "CONFIRMED" | "CANNOT" | "OTHER" | "REFUSAL";

/** Timers, data and participants as the base keeps them, in memory. */
export class Base
{
  readonly timers: CapabilityTimer[] = [];
  readonly stored = new Map<string, string>();
  people: CapabilityParticipant[] = [];
  readonly send = vi.fn<CapabilityParticipants["sendNotice"]>();
  readonly decide = vi.fn<() => Picked>();
  readonly capability: RuntimeCapability;

  constructor(names: readonly (string | null)[])
  {
    this.people = names.map((name, index) => ({
      participantId: `person-${String(index + 1)}`,
      personId: `person-${String(index + 1)}`,
      reference: `P${String(index + 1)}`,
      name,
      status: "WAITING",
      outcome: null,
      answer: null,
    }));
    this.send.mockImplementation(({ participantId }) =>
    {
      this.change(participantId, { status: "CONTACTED" });
      return Promise.resolve<NoticeDelivery>({ status: "SENT", conversationId });
    });
    const unused = (): never =>
    {
      throw new Error("The notice does not use this");
    };
    const host: CapabilityHost = {
      name: "notice-with-confirmation",
      models: unused,
      classifier: () => Promise.resolve(this.classifier()),
      workersAi: unused,
      conversation: { handOver: unused, withTeam: unused, giveBack: unused },
      recipients: { find: unused, openWork: unused, addParticipant: unused },
      tavilyQuota: { reserve: unused, exhaust: unused },
      media: { store: unused },
      environment: {},
      delivery: { deliver: unused },
      participants: { list: () => Promise.resolve(this.people), replies: unused, sendNotice: this.send },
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
          const timer: CapabilityTimer = {
            ...request,
            timerId: `timer-${String(this.timers.length + 1)}`,
            attempts: 0,
            createdAt: "2026-12-24T12:00:00Z",
            status: "PENDING",
          };
          this.timers.push(timer);
          return Promise.resolve({ timer, created: true });
        },
        cancel: unused,
        list: (id) => Promise.resolve(this.timers.filter((timer) => timer.workId === id)),
        listPending: unused,
        unrequestedDeliveries: unused,
      },
    };
    this.capability = noticeWithConfirmation(host);
  }

  private classifier(): Classifier
  {
    return new Classifier({
      id: "test-decision",
      model: {
        specificationVersion: "v4",
        provider: "test",
        modelId: "simulated",
        supportedQuestionTypes: ["choice"],
        doDecide: () =>
        {
          const choice = this.decide();
          return Promise.resolve({
            answers: { answer: choice === "REFUSAL" ? { type: "refusal" } : { type: "choice", choice } },
            usage: { inputTokens: 1 },
            warnings: [],
          });
        },
      },
    });
  }

  change(participantId: string, change: Partial<CapabilityParticipant>): void
  {
    this.people = this.people.map((person) =>
      person.participantId === participantId ? { ...person, ...change } : person
    );
  }

  /** One pass of the sweep over every pending timer, saving what each one became only at the end, as the base does. */
  async sweep(): Promise<readonly TimerResult[]>
  {
    const due = this.timers.filter(({ status }) => status === "PENDING");
    const results = await this.capability.deliverTimers?.(due, workRun(), new AbortController().signal) ?? [];
    for (const { timerId, delivery } of results)
    {
      const index = this.timers.findIndex((timer) => timer.timerId === timerId);
      const timer = this.timers[index];
      if (timer === undefined) continue;
      if (delivery.kind === "DEFERRED")
      {
        this.timers[index] = { ...timer, dueAt: delivery.until ?? timer.dueAt };
      }
      else if (delivery.kind !== "RETRY") this.timers[index] = { ...timer, status: "DELIVERED" };
    }
    return results;
  }

  async call(input: JsonObject, run: CapabilityRun = workRun(), name = "send_notice"): Promise<unknown>
  {
    const tool = (await this.capability.tools?.(run))?.[name];
    if (tool === undefined || !("execute" in tool) || tool.execute === undefined)
    {
      throw new Error(`No tool ${name}`);
    }
    return await tool.execute(input, { requestContext: run.requestContext, observe: noopObserve });
  }

  reply(participantId: string, text: string, run: CapabilityRun = workRun())
  {
    return this.capability.onParticipantReply?.(
      { workId, participantId, messageId: "message", text, lastMessage: "Can you come?" },
      run,
      new AbortController().signal,
    );
  }
}

export function workRun(change: Partial<CapabilityRun> = {}): CapabilityRun
{
  return {
    kind: "WORK",
    scope: "PRIVATE",
    ownConversation: false,
    identifiedSpeaker: false,
    tenantId: "019b0000-0000-7000-8000-00000000000c",
    personId: null,
    externalPersonId: null,
    owner: { workId },
    workCapability: null,
    wakeId: "wake-1",
    locale: "pt-BR",
    timeZone: "America/Sao_Paulo",
    // A request that an application made on nobody's behalf.
    timerBinding: null,
    settings: {},
    requestContext: new RequestContext(),
    ...change,
  };
}
