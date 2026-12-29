import { CapabilityManifestSchema, runtimeExtensionKey } from "@agentjarvix/sdk/capability";
import { readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Base, conversationRun, workId, workRun } from "./support.ts";

beforeAll(() =>
{
  vi.useFakeTimers({ now: new Date("2026-12-01T12:00:00Z"), toFake: ["Date"] });
});
afterAll(() =>
{
  vi.useRealTimers();
});

const nobody = { contactCard: null, phone: null, contactId: null };
const ana = "019b0000-0000-7000-8000-0000000000a1";
const bruno = "019b0000-0000-7000-8000-0000000000b2";
const request = "Avisar que a reunião mudou para 15h";
const replyBy = "2026-12-02T09:00:00-03:00";

describe("the package", () =>
{
  const { [runtimeExtensionKey]: runtime } = CapabilityManifestSchema.parse(
    JSON.parse(readFileSync(new URL("../plugin.json", import.meta.url), "utf8")),
  ).extensions;

  it("opens works of its own, and calls no model", () =>
  {
    expect(runtime.opensWork).toBe(true);
    expect(runtime.needsWork).toBe(true);
    expect(runtime.runs).toEqual({ conversation: ["CONVERSATION"], work: ["WORK"] });
    expect(readdirSync(new URL("../skills", import.meta.url))).toEqual(Object.keys(runtime.runs));
    expect(runtime.modelAliases).toEqual([]);
  });

  it("gives each run only its own tools", async () =>
  {
    const base = new Base();
    expect(await base.tools(conversationRun())).toEqual(["find_contacts", "delegate_conversation"]);
    expect(await base.tools(workRun())).toEqual([
      "find_contacts",
      "add_participant",
      "schedule_no_reply_notice",
    ]);
    // Another work also talks with whom it finds, but its silence is not this capability's.
    expect(await base.tools(workRun(null))).toEqual(["find_contacts", "add_participant"]);
    expect(await base.tools(conversationRun({ kind: "COMPOSITION" }))).toEqual([]);
  });
});

describe("the conversation is told", () =>
{
  it("to make one work of what is asked of several people", () =>
  {
    expect(readFileSync(new URL("../skills/conversation/SKILL.md", import.meta.url), "utf8")).toContain(
      "When they ask the same of several people, such as to ask each guest something or to tell the family something and see who confirms, do not call delegate_conversation: route it with route_work as one new goal that names each of them.",
    );
  });
});

describe("find_contacts", () =>
{
  it("gives the personReference of a work's participant and of a group member, and says what each id is for", async () =>
  {
    const base = new Base();
    base.find.mockResolvedValue([
      { contactId: ana, personReference: "provider:7", name: "Ana Reparos", workGoal: "Consertar a pia" },
      { contactId: bruno, personReference: "ana-7", name: "Ana", workGoal: null },
    ]);
    for (const run of [conversationRun(), workRun(null)])
    {
      expect(await base.call(run, "find_contacts", { name: "Ana" })).toEqual({
        contacts: [
          {
            contactId: ana,
            personReference: "provider:7",
            name: "Ana Reparos",
            workGoal: "Consertar a pia",
          },
          { contactId: bruno, personReference: "ana-7", name: "Ana" },
        ],
      });
    }
    expect(readFileSync(new URL("../src/find-contacts.ts", import.meta.url), "utf8")).toContain(
      "Give its personReference as a reminder's targetReference for a WHEN_TALKING alert, when the person wants to be reminded when they talk to them, or as its assigneeId to assign a Group Reminder to that member; never contactId for either.",
    );
  });
});

describe("delegate_conversation", () =>
{
  it("opens a work with a card, a number or someone that find_contacts showed", async () =>
  {
    const base = new Base();
    base.openWork.mockResolvedValue({ status: "OPENED", recipientName: "Heitor" });
    base.find.mockResolvedValue([
      { contactId: ana, personReference: "heitor-7", name: "Heitor Lima", workGoal: null },
      {
        contactId: bruno,
        personReference: "provider:7",
        name: "Heitor Alves",
        workGoal: "Consertar a pia",
      },
    ]);
    const run = conversationRun();
    expect(await base.call(run, "find_contacts", { name: "Heitor" })).toEqual({
      contacts: [
        { contactId: ana, personReference: "heitor-7", name: "Heitor Lima" },
        {
          contactId: bruno,
          personReference: "provider:7",
          name: "Heitor Alves",
          workGoal: "Consertar a pia",
        },
      ],
    });
    for (const named of [{ contactCard: 0 }, { phone: "+5511988887777" }, { contactId: bruno }])
    {
      expect(
        await base.call(run, "delegate_conversation", { recipient: { ...nobody, ...named }, request }),
      ).toMatchObject({ status: "STARTED", reason: null, recipientName: "Heitor" });
    }
    expect(base.openWork.mock.calls.map(([work]) => work)).toEqual([
      { recipient: { by: "CARD", position: 0 }, goal: request },
      { recipient: { by: "PHONE", phone: "+5511988887777" }, goal: request },
      { recipient: { by: "CONTACT", contactId: bruno }, goal: request },
    ]);
  });

  it("starts nothing when it is not clear who the recipient is", async () =>
  {
    const base = new Base();
    for (
      const recipient of [
        nobody,
        { ...nobody, contactCard: 0, phone: "+5511988887777" },
        { ...nobody, phone: "+5511988887777", contactId: ana },
      ]
    )
    {
      expect(await base.call(conversationRun(), "delegate_conversation", { recipient, request }))
        .toMatchObject({ status: "REFUSED", reason: "INDETERMINATE" });
    }
    expect(base.openWork).not.toHaveBeenCalled();
  });

  it("gives the model the reason of a refusal", async () =>
  {
    const base = new Base();
    const refused = {
      status: "REFUSED",
      reason: "NAME_UNKNOWN",
      recipientName: null,
      detail: "Ask the person their name first.",
    } as const;
    base.openWork.mockResolvedValue(refused);
    const recipient = { ...nobody, contactCard: 0 };
    expect(await base.call(conversationRun(), "delegate_conversation", { recipient, request }))
      .toEqual(refused);
  });
});

describe("add_participant", () =>
{
  const provider = {
    cardReference: null,
    phone: "+5511977776666",
    contactId: null,
    name: "Encanador",
    externalPersonId: "p-1",
  };

  it("brings in someone new, with the application's own id for them", async () =>
  {
    const base = new Base();
    base.addParticipant.mockResolvedValue({
      status: "ADDED",
      participantId: "participant-2",
      reference: "P2",
    });
    expect(await base.call(workRun(null), "add_participant", provider))
      .toEqual({ status: "ADDED", participantReference: "P2" });
    expect(base.addParticipant.mock.calls[0]?.[0]).toEqual({
      contact: { phone: "+5511977776666" },
      name: "Encanador",
      externalPersonId: "p-1",
    });
  });

  it("brings in each person by the reference that find_contacts gave, even in a later run", async () =>
  {
    const base = new Base();
    base.addParticipant.mockResolvedValue({
      status: "ADDED",
      participantId: "participant-2",
      reference: "P2",
    });
    base.find.mockResolvedValueOnce([{
      contactId: ana,
      personReference: "ana-7",
      name: "Ana",
      workGoal: null,
    }]);
    base.find.mockResolvedValueOnce([{
      contactId: bruno,
      personReference: "bruno-7",
      name: "Bruno",
      workGoal: null,
    }]);
    expect(await base.call(workRun(null), "find_contacts", { name: "Ana" }))
      .toEqual({ contacts: [{ contactId: ana, personReference: "ana-7", name: "Ana" }] });
    const later = workRun(null);
    expect(await base.call(later, "find_contacts", { name: "Bruno" }))
      .toEqual({ contacts: [{ contactId: bruno, personReference: "bruno-7", name: "Bruno" }] });
    for (const contactId of [ana, bruno])
    {
      expect(
        await base.call(later, "add_participant", { ...provider, phone: null, name: null, contactId }),
      ).toEqual({ status: "ADDED", participantReference: "P2" });
    }
    expect(base.addParticipant.mock.calls.map(([added]) => added.contact))
      .toEqual([{ contactId: ana }, { contactId: bruno }]);
  });

  it("takes the contactReference that a tool gave in the place of a card, and says so to the model", async () =>
  {
    const base = new Base();
    base.addParticipant.mockResolvedValue({
      status: "ADDED",
      participantId: "participant-2",
      reference: "P2",
    });
    const found = { ...provider, phone: null, cardReference: "provider:7" };
    expect(await base.call(workRun(null), "add_participant", found))
      .toEqual({ status: "ADDED", participantReference: "P2" });
    expect(base.addParticipant.mock.calls[0]?.[0].contact).toEqual({ cardReference: "provider:7" });
    expect(readFileSync(new URL("../src/participant.ts", import.meta.url), "utf8"))
      .toContain("or the contactReference a tool gave");
  });

  it("gives the model the refusal of a reference that the person does not reach", async () =>
  {
    const base = new Base();
    base.addParticipant.mockResolvedValue({
      status: "REFUSED",
      reason: "INDETERMINATE",
      recipientName: null,
      detail: "Nobody was added.",
    });
    expect(await base.call(workRun(), "add_participant", { ...provider, phone: null, contactId: "made-up" }))
      .toEqual({ status: "REFUSED", reason: "INDETERMINATE", detail: "Nobody was added." });
  });

  it("adds nobody without exactly one contact", async () =>
  {
    const base = new Base();
    for (const change of [{ phone: null }, { cardReference: "C1" }, { contactId: ana }])
    {
      expect(await base.call(workRun(), "add_participant", { ...provider, ...change }))
        .toMatchObject({ status: "REFUSED", reason: "INDETERMINATE" });
    }
    expect(base.addParticipant).not.toHaveBeenCalled();
  });
});

describe("the notice that the person did not reply", () =>
{
  const input = { participantReference: "P1", replyBy };

  it("wakes the work once, and a reply or the end of the work cancels it", async () =>
  {
    const base = new Base();
    expect(await base.call(workRun(), "schedule_no_reply_notice", input)).toMatchObject({ scheduled: true });
    expect(
      await base.call(workRun(), "schedule_no_reply_notice", { ...input, replyBy: "2026-12-05T12:00:00Z" }),
    )
      .toMatchObject({ scheduled: false });
    expect(base.timers).toMatchObject([{
      dueAt: replyBy,
      workId,
      sourceId: "participant-1",
      cancelOn: ["PARTICIPANT_REPLY"],
      // The base cancels at the end of a work only the timers that name nobody.
      personId: null,
      ownerGroupId: null,
    }]);
    expect(
      await base.capability.deliverTimers?.(
        base.timers,
        conversationRun({ kind: "COMPOSITION", owner: { workId } }),
        new AbortController().signal,
      ),
    ).toEqual([{ timerId: "timer-1", delivery: { kind: "WAKE_WORK" } }]);
  });

  it("is not scheduled before the first message, for a moment that passed or for someone unknown", async () =>
  {
    const waiting = new Base("WAITING");
    expect(await waiting.call(workRun(), "schedule_no_reply_notice", input)).toMatchObject({
      scheduled: false,
    });
    const base = new Base();
    for (const change of [{ replyBy: "2026-12-01T11:00:00Z" }, { participantReference: "P9" }])
    {
      expect(await base.call(workRun(), "schedule_no_reply_notice", { ...input, ...change }))
        .toMatchObject({ scheduled: false });
    }
    expect([...waiting.timers, ...base.timers]).toEqual([]);
  });
});
