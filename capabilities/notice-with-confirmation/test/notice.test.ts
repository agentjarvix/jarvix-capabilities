import {
  CapabilityManifestSchema,
  type CapabilityParticipant,
  runtimeExtensionKey,
} from "@agentjarvix/sdk/capability";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { InsistMissingInputSchema } from "../src/insist-missing.ts";
import { closingSummary } from "../src/notice-reply.ts";
import { noticeFor } from "../src/notice.ts";
import { SendNoticeInputSchema } from "../src/send-notice.ts";
import { Base, conversationId, workRun } from "./support.ts";

const notice = {
  text: "Oi, {name}! Escrevo em nome de {{requester}}. A reunião é amanhã às 9h. Você confirma?",
  noticeOnly: true,
};
const team = (size: number): readonly string[] =>
  Array.from({ length: size }, (_, index) => `Pessoa ${String(index + 1)}`);

describe("the package", () =>
{
  const { [runtimeExtensionKey]: runtime } = CapabilityManifestSchema.parse(
    JSON.parse(readFileSync(new URL("../plugin.json", import.meta.url), "utf8")),
  ).extensions;

  it("needs Follow-up, the decision model and its own timers", () =>
  {
    expect(runtime.requires).toEqual(["follow-up"]);
    expect(runtime.modelAliases).toEqual(["decision"]);
    expect(runtime.needsWork).toBe(true);
    expect(runtime.wakes).toEqual([{ on: "TIMER" }]);
    expect(readdirSync(new URL("../skills", import.meta.url))).toEqual(Object.keys(runtime.runs));
  });

  it("joins the works, except one that a capability opened, such as a message to someone", () =>
  {
    const { capability } = new Base([]);
    expect(Object.keys(capability.tools?.(workRun()) ?? {})).toEqual(["send_notice", "insist_missing"]);
    expect(runtime.joinsOpenedWork).toBe(false);
    expect(capability.tools?.(workRun({ kind: "CONVERSATION", owner: { conversationId } }))).toEqual({});
  });
});

describe("sending", () =>
{
  it("sends one text to the whole list, each with their name, 8 seconds apart", async () =>
  {
    const base = new Base(team(40));
    expect(await base.call(notice)).toEqual({ scheduled: 40, text: notice.text });
    const due = base.timers.map(({ dueAt }) => Date.parse(dueAt));
    expect(due.map((at) => at - (due[0] ?? 0))).toEqual(due.map((_, index) => index * 8_000));
    await base.sweep();
    expect(base.send).toHaveBeenCalledTimes(40);
    expect(base.send.mock.calls.map(([{ text }]) => text)).toEqual(
      team(40).map((name) =>
        `Oi, ${name}! Escrevo em nome de {{requester}}. A reunião é amanhã às 9h. Você confirma?`
      ),
    );
    expect(new Set(base.send.mock.calls.map(([{ operationId }]) => operationId)).size).toBe(40);
    expect(base.timers.every(({ status, personId }) => status === "DELIVERED" && personId === null)).toBe(
      true,
    );
  });

  it("holds until the next day what the number's limit left out, and then sends only that", async () =>
  {
    const base = new Base(team(40));
    await base.call(notice);
    const retryAt = "2026-12-25T00:00:00Z";
    const send = base.send.getMockImplementation();
    if (send === undefined) throw new Error("No send");
    base.send.mockImplementation((...sent) =>
      base.send.mock.calls.length > 25 ? Promise.resolve({ status: "DEFERRED", retryAt }) : send(...sent)
    );
    const results = await base.sweep();
    expect(results.filter(({ delivery }) => delivery.kind === "DELIVERED")).toHaveLength(25);
    expect(results.slice(25).map(({ delivery }) => delivery))
      .toEqual(Array.from({ length: 15 }, () => ({ kind: "DEFERRED", until: retryAt })));
    expect(await base.capability.context?.(workRun())).toMatchObject({
      notice: { waitingToGoOut: team(40).slice(25).map((_, index) => `P${String(index + 26)}`) },
    });
    base.send.mockClear();
    base.send.mockImplementation(send);
    await base.sweep();
    expect(base.send.mock.calls.map(([{ participantId }]) => participantId))
      .toEqual(team(40).slice(25).map((_, index) => `person-${String(index + 26)}`));
  });

  it("keeps the first text and gives it once to each person, whatever the tool is asked again", async () =>
  {
    const base = new Base(["Ana", "Bia"]);
    await base.call({ ...notice, participantReferences: ["P1"] });
    expect(await base.call({ ...notice, text: "{name}, outro texto de {{requester}}" })).toEqual({
      scheduled: 1,
      text: notice.text,
    });
    expect(await base.call(notice)).toEqual({ scheduled: 0, text: notice.text });
    expect(base.timers).toHaveLength(2);
    await base.sweep();
    expect(await base.call(notice)).toEqual({ scheduled: 0, reason: "NO_ONE_TO_WRITE_TO" });
    expect(await base.call({ ...notice, participantReferences: ["P1"] })).toEqual({
      scheduled: 0,
      reason: "ALREADY_CONTACTED",
      participantReferences: ["P1"],
    });
  });

  it("refuses someone who is not in the work", async () =>
  {
    const base = new Base(["Ana"]);
    expect(await base.call({ ...notice, participantReferences: ["P1", "P9"] })).toEqual({
      scheduled: 0,
      reason: "UNKNOWN_PARTICIPANT",
      participantReferences: ["P9"],
    });
    expect(base.timers).toEqual([]);
  });

  it.each([
    ["without the person's name", "Oi! Escrevo em nome de {{requester}}. Você vem?"],
    ["without who asks", "Oi, {name}! Você vem?"],
    [
      "with who asks twice",
      "Oi, {name}! Escrevo em nome de {{requester}}. {{requester}} pergunta: você vem?",
    ],
    [
      "with the person's name marked as who asks is",
      "Oi, {{name}}! Escrevo em nome de {{requester}}. Você vem?",
    ],
    ["with a mark that nobody fills in", "Oi, {name}! Escrevo em nome de {{requester}}. Você vem a {local}?"],
  ])("refuses a text %s before anything is scheduled", async (_case, text) =>
  {
    const base = new Base(["Ana"]);
    expect(SendNoticeInputSchema.safeParse({ ...notice, text }).success).toBe(false);
    await base.call({ ...notice, text });
    expect(base.timers).toEqual([]);
    expect(await base.capability.context?.(workRun())).toEqual({});
  });

  it("wakes the work for who it could not reach, tries a failure again and drops who was erased", async () =>
  {
    const base = new Base(["Ana", "Bia", "Caio", "Davi", "Eva"]);
    await base.call(notice);
    base.people = base.people.filter(({ name }) => name !== "Eva");
    base.send.mockResolvedValueOnce({ status: "REFUSED", reason: "UNVERIFIED" })
      .mockResolvedValueOnce({ status: "NOT_SENT" })
      .mockRejectedValueOnce(new Error("The gateway is down"))
      .mockResolvedValueOnce({ status: "UNCONFIRMED", conversationId });
    expect((await base.sweep()).map(({ delivery }) => delivery)).toEqual([
      { kind: "WAKE_WORK" },
      { kind: "WAKE_WORK" },
      { kind: "RETRY" },
      { kind: "DELIVERED", conversationId },
      { kind: "DROPPED", reason: "NOT_RELEVANT" },
    ]);
  });

  it.each([
    ["Oi, {name}! Você vem?", "Ana", "Oi, Ana! Você vem?"],
    ["Oi, {name}! Você vem?", "$& Ana", "Oi, $& Ana! Você vem?"],
    ["Oi {name}, você vem?", null, "Oi, você vem?"],
    ["{name}, você vem?", null, "você vem?"],
  ])("writes %s for %s", (text, name, written) =>
  {
    expect(noticeFor(text, name)).toBe(written);
  });
});

describe("insisting", () =>
{
  const text = "{name}, consegue me dizer se você vem?";
  async function sent(size: number): Promise<Base>
  {
    const base = new Base(team(size));
    await base.call(notice);
    await base.sweep();
    base.send.mockClear();
    return base;
  }
  const insist = (base: Base, wakeId = "wake-1") =>
    base.call({ text }, workRun({ wakeId }), "insist_missing");

  it("sends one text of the model to each person who is missing, 8 seconds apart", async () =>
  {
    const base = await sent(40);
    expect(await insist(base)).toEqual({ scheduled: 40 });
    const due = base.timers.slice(40).map(({ dueAt }) => Date.parse(dueAt));
    expect(due.map((at) => at - (due[0] ?? 0))).toEqual(due.map((_, index) => index * 8_000));
    await base.sweep();
    expect(base.send.mock.calls.map(([sending]) => sending.text))
      .toEqual(team(40).map((name) => `${name}, consegue me dizer se você vem?`));
  });

  it.each<[boolean, Partial<CapabilityParticipant>]>([
    // The same cases as in the test of Follow-up: both have the same rule of who is still missing.
    [true, { status: "CONTACTED" }],
    [true, { status: "REPLIED" }],
    [false, { status: "REPLIED", answer: "CONFIRMED" }],
    [false, { status: "REPLIED", answer: "CANNOT" }],
    [false, { status: "REPLIED", outcome: "REFUSED" }],
    [false, { status: "REPLIED", outcome: "WRONG_NUMBER" }],
    [false, { status: "REPLIED", outcome: "CLOSED" }],
    [false, { status: "RELEASED" }],
    [false, { status: "UNREACHABLE" }],
    [false, { status: "WAITING" }],
  ])("insists: %s with a person %j", async (missing, change) =>
  {
    const base = await sent(1);
    base.change("person-1", change);
    expect(await insist(base)).toEqual(
      missing ? { scheduled: 1 } : { scheduled: 0, reason: "NOTHING_TO_SEND" },
    );
  });

  it("insists with no one who answered or was not reached", async () =>
  {
    const base = await sent(4);
    base.change("person-1", { answer: "CONFIRMED" });
    base.change("person-2", { answer: "CANNOT" });
    base.change("person-3", { outcome: "WRONG_NUMBER" });
    expect(await insist(base)).toEqual({ scheduled: 1 });
    await base.sweep();
    expect(base.send.mock.calls.map(([{ participantId }]) => participantId)).toEqual(["person-4"]);
    base.change("person-4", { answer: "CONFIRMED" });
    expect(await insist(base, "wake-2")).toEqual({ scheduled: 0, reason: "NOTHING_TO_SEND" });
  });

  it("sends nothing to who answers before it goes out", async () =>
  {
    const base = await sent(2);
    await insist(base);
    base.change("person-1", { status: "REPLIED", answer: "CONFIRMED" });
    expect((await base.sweep()).map(({ delivery }) => delivery.kind)).toEqual(["DROPPED", "DELIVERED"]);
    expect(base.send).toHaveBeenCalledOnce();
    expect(base.timers.slice(2).every(({ cancelOn }) => cancelOn.includes("PARTICIPANT_REPLY"))).toBe(true);
  });

  it("insists once in a wake, also when its run is repeated after the messages went out", async () =>
  {
    const base = await sent(2);
    expect(await insist(base)).toEqual({ scheduled: 2 });
    await base.sweep();
    expect(await insist(base)).toEqual({ scheduled: 0, reason: "NOTHING_TO_SEND" });
    expect(base.timers).toHaveLength(4);
    expect(await insist(base, "wake-2")).toEqual({ scheduled: 2 });
  });

  it("sends nothing more while the last insistence is still on its way", async () =>
  {
    const base = await sent(2);
    await insist(base);
    expect(await insist(base, "wake-2")).toEqual({ scheduled: 0, reason: "NOTHING_TO_SEND" });
  });

  it("wakes the work when Follow-up does not let it go", async () =>
  {
    const base = await sent(1);
    await insist(base);
    base.send.mockResolvedValueOnce({ status: "REFUSED", reason: "CAPABILITY" });
    expect((await base.sweep()).map(({ delivery }) => delivery)).toEqual([{ kind: "WAKE_WORK" }]);
  });

  it("wakes the work once when everyone is at the limit of insisting", async () =>
  {
    const base = await sent(40);
    await insist(base);
    base.send.mockResolvedValue({ status: "REFUSED", reason: "CAPABILITY" });
    const kinds = (await base.sweep()).map(({ delivery }) => delivery.kind);
    expect(kinds).toEqual([...Array.from({ length: 39 }, () => "DROPPED"), "WAKE_WORK"]);
  });

  it.each(["", "{name}, {name}?", "{nome}, você vem?", "{{requester}} pergunta de novo"])(
    "refuses the text %j",
    (refused) =>
    {
      const input = { text: refused };
      expect(InsistMissingInputSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe("reading the answers", () =>
{
  async function sent(names: readonly string[], noticeOnly = true): Promise<Base>
  {
    const base = new Base(names);
    await base.call({ ...notice, noticeOnly });
    await base.sweep();
    return base;
  }
  it("records a clear answer, and the work ends by itself when it is all there is to do", async () =>
  {
    const base = await sent(["Ana", "Bia", "Caio", "Davi"]);
    base.change("person-1", { answer: "CONFIRMED" });
    base.change("person-3", { outcome: "WRONG_NUMBER" });
    base.change("person-4", { answer: "CONFIRMED" });
    base.decide.mockReturnValue("CANNOT");
    expect(await base.reply("person-2", "Não consigo")).toEqual({
      action: "ANSWERED",
      answer: "CANNOT",
      whenEveryoneAnswered: {
        action: "CLOSE_WORK",
        summary: "Confirmaram: Ana, Davi.\nNão podem: Bia.\nNão foi possível alcançar: Caio.",
      },
    });
  });

  it("wakes the work at the last answer when the request asks for something else", async () =>
  {
    const base = await sent(["Ana"], false);
    base.decide.mockReturnValue("CONFIRMED");
    expect(await base.reply("person-1", "Sim"))
      .toEqual({ action: "ANSWERED", answer: "CONFIRMED", whenEveryoneAnswered: { action: "WAKE_WORK" } });
  });

  it("does not end while the notice still has to go out to someone", async () =>
  {
    const base = new Base(["Ana", "Bia"]);
    await base.call(notice);
    base.change("person-1", { status: "REPLIED" });
    base.decide.mockReturnValue("CONFIRMED");
    expect(await base.reply("person-1", "Sim"))
      .toEqual({ action: "ANSWERED", answer: "CONFIRMED", whenEveryoneAnswered: null });
  });

  it("ends when everyone answered before the sweep saved that their notices went out", async () =>
  {
    const base = new Base(["Ana", "Bia"]);
    await base.call(notice);
    base.change("person-1", { status: "REPLIED" });
    base.change("person-2", { status: "REPLIED" });
    base.decide.mockReturnValue("CONFIRMED");
    expect(base.timers.every(({ status }) => status === "PENDING")).toBe(true);
    expect(await base.reply("person-2", "Sim")).toMatchObject({
      whenEveryoneAnswered: { action: "CLOSE_WORK" },
    });
  });

  it.each(["OTHER", "REFUSAL"] as const)("leaves to the work what the model read as %s", async (picked) =>
  {
    const base = await sent(["Ana"]);
    base.decide.mockReturnValue(picked);
    expect(await base.reply("person-1", "Vou tentar, que horas é?")).toEqual({ action: "WAKE_WORK" });
  });

  it("asks no model in a work without a notice, nor about a reply without text", async () =>
  {
    expect(await new Base(["Ana"]).reply("person-1", "Oi")).toEqual({ action: "WAKE_WORK" });
    const base = await sent(["Ana"]);
    expect(await base.reply("person-1", " ")).toEqual({ action: "WAKE_WORK" });
    expect(base.decide).not.toHaveBeenCalled();
  });

  it("shows the work each person of the list in one group", async () =>
  {
    const base = new Base(["Ana", "Bia", "Caio", "Davi", "Eva", "Fábio", "Gil"]);
    // The last one takes part in the work, and the notice is not for them.
    await base.call({ ...notice, participantReferences: ["P1", "P2", "P3", "P4", "P5", "P6"] });
    base.change("person-1", { status: "REPLIED", answer: "CONFIRMED" });
    base.change("person-2", { status: "REPLIED", answer: "CANNOT" });
    base.change("person-3", { status: "REPLIED" });
    base.change("person-4", { status: "REPLIED", outcome: "WRONG_NUMBER" });
    base.change("person-5", { status: "UNREACHABLE" });
    expect(await base.capability.context?.(workRun())).toEqual({
      notice: {
        text: notice.text,
        waitingToGoOut: ["P6"],
        confirmed: ["P1"],
        cannot: ["P2"],
        missing: ["P3"],
        notReached: ["P4", "P5"],
      },
    });
    expect(await new Base(["Ana"]).capability.context?.(workRun())).toEqual({});
  });

  it("writes the end in the language of the work, or in English", () =>
  {
    const [person] = new Base([null]).people;
    if (person === undefined) throw new Error("The work has one person");
    const groups = { waitingToGoOut: [], confirmed: [], cannot: [], missing: [person], notReached: [] };
    expect(closingSummary(groups, "es-MX")).toBe("No respondieron: alguien sin nombre.");
    expect(closingSummary(groups, "fr")).toBe("Did not answer: someone without a name.");
  });
});
