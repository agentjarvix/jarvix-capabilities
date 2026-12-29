import {
  CapabilityManifestSchema,
  type CapabilityParticipant,
  type CapabilityRun,
  runtimeExtensionKey,
} from "@agentjarvix/sdk/capability";
import { Ajv2020 } from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { FollowUpSettingsSchema } from "../src/follow-up-scheduling.ts";
import {
  Base,
  caseId,
  caseRun,
  conversationId,
  conversationRun,
  groupId,
  groupRun,
  personId,
} from "./support.ts";

beforeAll(() =>
{
  vi.useFakeTimers({ now: new Date("2026-12-01T12:00:00Z"), toFake: ["Date"] });
});
afterAll(() =>
{
  vi.useRealTimers();
});

function runtimeManifest()
{
  return CapabilityManifestSchema.parse(
    JSON.parse(readFileSync(new URL("../plugin.json", import.meta.url), "utf8")),
  ).extensions[runtimeExtensionKey];
}

it.each([
  [true, {}],
  [true, { intervalMinutes: 30, maximumAttempts: 2, unrequestedDailyLimit: 0 }],
  [false, { intervalMinutes: 0 }],
  [false, { intervalMinute: 30 }],
])("its manifest accepts the settings: %s for %j", (accepted, settings) =>
{
  expect(new Ajv2020().validate(runtimeManifest().settings ?? false, settings)).toBe(accepted);
});

it("stays out of a work that a capability opened, such as a message to someone: it is never insisted on", () =>
{
  expect(runtimeManifest().joinsOpenedWork).toBe(false);
});

it("needs work, so it stays out while the work of the tenant is off", () =>
{
  expect(runtimeManifest().needsWork).toBe(true);
});

it("opens a work for each fact that the application sends", async () =>
{
  const { capability } = new Base();
  const fact = { requestId: "request-1", fact: "Ana has not come for ten days", people: [] };
  expect(await capability.onFact?.(fact, conversationRun({ kind: "COMPOSITION" })))
    .toEqual({ action: "START_WORK", goal: "Follow up: Ana has not come for ten days" });
  expect(runtimeManifest().wakes).toContainEqual({ on: "APPLICATION_FACT" });
});

const commitment = {
  dueAt: "2026-12-02T09:00:00-03:00",
  context: "Tell whether the plumber answered",
  replaces: [],
};
const idleCheck = {
  dueAt: "2026-12-04T15:00:00Z",
  context: "Ask whether it still needs help",
  relevance: 0.6,
};
const checkIn = {
  subject: "Consulta",
  dueAt: "2026-12-13T12:00:00Z",
  context: "Ask how the appointment on the 12th went",
  relevance: 0.7,
  askedPlace: null,
};
const toPrivate = { ...checkIn, askedPlace: "PRIVATE" };
const toGroup = { ...checkIn, askedPlace: "GROUP" };

describe("case_schedule_follow_up", () =>
{
  it("schedules a requested commitment at its exact moment, for the Person or the whole Group", async () =>
  {
    const base = new Base();
    expect(await base.call(caseRun(), "case_schedule_follow_up", commitment)).toEqual({ scheduled: true });
    const inGroup = caseRun("operation:g", {
      timerBinding: {
        personId: null,
        ownerGroupId: groupId,
        conversationId,
        work: { workId: caseId, revision: "3" },
        operationId: "operation:g",
      },
    });
    await base.call(inGroup, "case_schedule_follow_up", commitment);
    expect(base.timers).toMatchObject([
      {
        personId,
        ownerGroupId: null,
        conversationId: null,
        workId: caseId,
        dueAt: commitment.dueAt,
        settings: { source: "CASE", requested: true, relevance: 1 },
      },
      { personId: null, ownerGroupId: groupId, conversationId },
    ]);
  });

  it("keeps the one of the same day when the Case is woken, whatever its wording, and takes another day", async () =>
  {
    const base = new Base();
    await base.call(caseRun(), "case_schedule_follow_up", commitment);
    const again = {
      dueAt: "2026-12-02T14:00:00Z",
      context: "Update the Person on any plumber answer",
      replaces: [],
    };
    expect(await base.call(caseRun("operation:1"), "case_schedule_follow_up", again)).toEqual({
      scheduled: false,
      reason: "ALREADY_SCHEDULED",
      scheduledDueAt: commitment.dueAt,
      scheduledContext: commitment.context,
    });
    const another = { ...again, dueAt: "2026-12-04T12:00:00Z" };
    expect(await base.call(caseRun("operation:1"), "case_schedule_follow_up", another)).toEqual({
      scheduled: true,
    });
  });

  it("takes the place of the earlier ones that a new date replaces, and leaves the commitment about something else", async () =>
  {
    const base = new Base();
    const elsewhere = { dueAt: "2026-12-03T12:00:00Z", context: "Send the painter's quote", replaces: [] };
    const pending = () =>
      base.timers.filter(({ status }) => status === "PENDING").map(({ context }) => context);
    await base.call(caseRun(), "case_schedule_idle_check", idleCheck);
    await base.call(caseRun(), "case_schedule_follow_up", commitment);
    await base.call(caseRun(), "case_schedule_follow_up", elsewhere);
    const run = caseRun("operation:1");
    expect(await base.capability.context?.(run)).toMatchObject({
      scheduledFollowUps: [{ index: 0, source: "IDLE_CASE" }, { index: 1 }, { index: 2 }],
    });
    const postponed = { dueAt: "2027-01-04T13:00:00Z", context: "Go back to the plumber", replaces: [0, 1] };
    expect(await base.call(run, "case_schedule_follow_up", postponed)).toEqual({
      scheduled: true,
      replaced: 2,
    });
    expect(pending()).toEqual([elsewhere.context, postponed.context]);
  });

  it("changes the hour of a commitment on the same day, and refuses an index that the Case did not list", async () =>
  {
    const base = new Base();
    await base.call(caseRun(), "case_schedule_follow_up", commitment);
    const run = caseRun("operation:1");
    await base.capability.context?.(run);
    const later = { ...commitment, dueAt: "2026-12-02T20:00:00Z" };
    expect(await base.call(run, "case_schedule_follow_up", { ...later, replaces: [1] }))
      .toEqual({ scheduled: false, reason: "UNKNOWN_INDEX" });
    expect(base.timers.map(({ status }) => status)).toEqual(["PENDING"]);
    expect(await base.call(run, "case_schedule_follow_up", { ...later, replaces: [0] }))
      .toEqual({ scheduled: true, replaced: 1 });
    expect(base.timers.map(({ status }) => status)).toEqual(["CANCELLED", "PENDING"]);
  });

  it("cancels the earlier date also when the new one was already scheduled, and keeps the new one in a repeated call", async () =>
  {
    const base = new Base();
    const newDate = { ...commitment, dueAt: "2027-01-04T13:00:00Z" };
    await base.call(caseRun("operation:0"), "case_schedule_follow_up", commitment);
    await base.call(caseRun("operation:1"), "case_schedule_follow_up", newDate);
    const run = caseRun("operation:1");
    await base.capability.context?.(run);
    expect(await base.call(run, "case_schedule_follow_up", { ...newDate, replaces: [0] }))
      .toMatchObject({ scheduled: false, reason: "ALREADY_SCHEDULED", replaced: 1 });
    await base.call(run, "case_schedule_follow_up", { ...newDate, replaces: [1] });
    expect(base.timers.map(({ status }) => status)).toEqual(["CANCELLED", "PENDING"]);
  });

  it("refuses a moment that is not in the future", async () =>
  {
    const base = new Base();
    const past = { ...commitment, dueAt: "2026-12-01T12:00:00Z" };
    expect(await base.call(caseRun(), "case_schedule_follow_up", past))
      .toEqual({ scheduled: false, reason: "NOT_IN_THE_FUTURE" });
    expect(base.timers).toEqual([]);
  });
});

describe("the idle check", () =>
{
  it("is one per state of the Case, and a new one replaces the one still waiting", async () =>
  {
    const base = new Base();
    await base.call(caseRun("operation:a"), "case_schedule_idle_check", idleCheck);
    await base.call(caseRun("operation:b"), "case_schedule_idle_check", idleCheck);
    expect(base.timers).toMatchObject([{ idempotencyKey: `idle-case:${caseId}:3`, status: "PENDING" }]);
    await base.call(caseRun("operation:c", {}, "4"), "case_schedule_idle_check", idleCheck);
    expect(base.timers.map(({ status }) => status)).toEqual(["CANCELLED", "PENDING"]);
  });

  it("is asked for once before the Case waits, and not when there is one or the Person cancelled it", async () =>
  {
    const base = new Base();
    const run = caseRun();
    expect(await base.capability.beforeWait?.(run)).toContain("case_schedule_idle_check");
    expect(await base.capability.beforeWait?.(run)).toBeNull();
    await base.call(run, "case_schedule_idle_check", idleCheck);
    expect(await base.capability.beforeWait?.(caseRun())).toBeNull();
    base.end(base.timers[0]?.timerId ?? "", "CANCELLED");
    expect(await base.capability.beforeWait?.(caseRun())).toBeNull();
  });

  it("is asked for again once the last one was delivered", async () =>
  {
    const base = new Base();
    await base.call(caseRun(), "case_schedule_idle_check", idleCheck);
    base.end(base.timers[0]?.timerId ?? "", "DELIVERED");
    expect(await base.capability.beforeWait?.(caseRun())).toContain("case_schedule_idle_check");
  });
});

describe("schedule_check_in", () =>
{
  const inPrivate = { personId, ownerGroupId: null, conversationId: null };
  const inTheGroup = { personId: null, ownerGroupId: groupId, conversationId };
  const waiting = (base: Base) => base.timers.filter(({ status }) => status === "PENDING");

  it("goes where the fact was told, and in private when the Person asks for it in the Group", async () =>
  {
    const settings = { source: "CHECK_IN", requested: false, relevance: 0.7, subject: "Consulta" };
    for (
      const [run, input, place] of [
        [conversationRun(), checkIn, inPrivate],
        [conversationRun(), toPrivate, inPrivate],
        [groupRun(), checkIn, inTheGroup],
        [groupRun(), toGroup, inTheGroup],
        [groupRun(), toPrivate, inPrivate],
      ] as const
    )
    {
      const base = new Base();
      expect(await base.call(run, "schedule_check_in", input)).toEqual({ scheduled: true });
      expect(base.timers).toMatchObject([{ ...place, settings }]);
    }
  });

  it("changes place when the Person asks, in both directions and back again, with one waiting", async () =>
  {
    const base = new Base();
    await base.call(groupRun(), "schedule_check_in", checkIn);
    for (
      const [run, input, place] of [
        [groupRun(), toPrivate, inPrivate],
        [groupRun(), toGroup, inTheGroup],
        [conversationRun(), toPrivate, inPrivate],
        [groupRun(), toGroup, inTheGroup],
      ] as const
    )
    {
      expect(await base.call(run, "schedule_check_in", input)).toEqual({ scheduled: true, moved: true });
      expect(waiting(base)).toMatchObject([place]);
    }
    expect(base.timers).toHaveLength(5);
  });

  it("stays where it is when the Person only mentions it in another place, without repeating what it says", async () =>
  {
    for (
      const [first, second, place] of [
        [conversationRun(), groupRun(), inPrivate],
        [groupRun(), conversationRun(), inTheGroup],
      ] as const
    )
    {
      const base = new Base();
      await base.call(first, "schedule_check_in", checkIn);
      expect(await base.call(second, "schedule_check_in", checkIn))
        .toEqual({ scheduled: false, reason: "ALREADY_SCHEDULED" });
      expect(base.timers).toMatchObject([{ ...place, status: "PENDING" }]);
    }
  });

  it("cannot go to a group from the private chat, which does not say which one", async () =>
  {
    const base = new Base();
    expect(await base.call(conversationRun(), "schedule_check_in", toGroup))
      .toEqual({ scheduled: false, reason: "ASK_IN_THE_GROUP" });
    expect(base.timers).toEqual([]);
  });

  it("does not come back by itself after the Person cancelled it, only when they ask for its place", async () =>
  {
    const base = new Base();
    await base.call(groupRun(), "schedule_check_in", checkIn);
    const run = groupRun();
    await base.capability.context?.(run);
    await base.call(run, "cancel_follow_up", { index: 0 });
    expect(await base.call(groupRun(), "schedule_check_in", checkIn)).toMatchObject({ scheduled: false });
    expect(waiting(base)).toEqual([]);
    expect(await base.call(groupRun(), "schedule_check_in", toGroup)).toEqual({ scheduled: true });
    expect(waiting(base)).toMatchObject([inTheGroup]);
  });

  it("is still the Person's when the first call stopped before keeping whose it is", async () =>
  {
    const base = new Base();
    await base.call(groupRun(), "schedule_check_in", checkIn);
    base.stored.clear();
    expect(await base.call(groupRun(), "schedule_check_in", checkIn)).toMatchObject({ scheduled: false });
    expect(await base.call(conversationRun(), "stop_check_ins", { subject: "consulta" }))
      .toMatchObject({ cancelledCheckIns: 1 });
  });

  it("is each member's own in a Group, also on the same subject and day", async () =>
  {
    const base = new Base();
    const other = groupRun("019b0000-0000-7000-8000-000000000002");
    await base.call(groupRun(), "schedule_check_in", checkIn);
    expect(await base.call(other, "schedule_check_in", checkIn)).toEqual({ scheduled: true });
    // Asked in private: the other member's stays in the Group.
    expect(await base.call(conversationRun(), "stop_check_ins", { subject: "consulta" }))
      .toEqual({ stoppedSubjects: ["consulta"], cancelledCheckIns: 1 });
    expect(base.timers.map(({ status }) => status)).toEqual(["CANCELLED", "PENDING"]);
  });

  it("is one per Person, subject and day, whatever the words it came from", async () =>
  {
    const base = new Base();
    await base.call(conversationRun(), "schedule_check_in", checkIn);
    const same = {
      ...checkIn,
      subject: " CONSULTA ",
      dueAt: "2026-12-13T18:00:00Z",
      context: "Check the visit",
    };
    expect(await base.call(conversationRun(), "schedule_check_in", same)).toMatchObject({
      scheduled: false,
      reason: "ALREADY_SCHEDULED",
      scheduledDueAt: checkIn.dueAt,
    });
    for (const other of [{ ...checkIn, subject: "Dentista" }, { ...checkIn, dueAt: "2026-12-20T12:00:00Z" }])
    {
      expect(await base.call(conversationRun(), "schedule_check_in", other)).toEqual({ scheduled: true });
    }
  });

  it("refuses an unidentified participant and a moment that is not in the future", async () =>
  {
    const base = new Base();
    expect(await base.call(groupRun(null), "schedule_check_in", checkIn))
      .toEqual({ scheduled: false, reason: "NO_AUDIENCE" });
    expect(
      await base.call(conversationRun(), "schedule_check_in", { ...checkIn, dueAt: "2026-11-30T12:00:00Z" }),
    )
      .toEqual({ scheduled: false, reason: "NOT_IN_THE_FUTURE" });
    expect(base.timers).toEqual([]);
  });
});

describe("the Follow-ups in a turn", () =>
{
  it("are listed by position, and cancelled by it", async () =>
  {
    const base = new Base();
    const [first, second] = [base.add({ context: "First" }), base.add({ context: "Second" })];
    const run = conversationRun();
    expect(await base.call(run, "cancel_follow_up", { index: 0 }))
      .toEqual({ cancelled: false, reason: "UNKNOWN_INDEX" });
    expect(await base.capability.context?.(run)).toEqual({
      followUps: [
        { index: 0, summary: "First", dueAt: first.dueAt, subject: "consulta" },
        { index: 1, summary: "Second", dueAt: second.dueAt, subject: "consulta" },
      ],
      stoppedCheckInSubjects: [],
    });
    expect(await base.call(run, "cancel_follow_up", { index: 1 })).toEqual({ cancelled: true });
    expect(base.timers.map(({ status }) => status)).toEqual(["PENDING", "CANCELLED"]);
    expect(await base.call(run, "cancel_follow_up", { index: 1 }))
      .toEqual({ cancelled: false, reason: "NOT_SCHEDULED" });
    expect(await base.call(run, "cancel_follow_up", { index: 5 }))
      .toEqual({ cancelled: false, reason: "UNKNOWN_INDEX" });
  });

  it("are the Group's in a Group, with nobody's stopped subjects, and none for an unidentified participant", async () =>
  {
    const base = new Base();
    base.add({ context: "The Person's" });
    base.add({ context: "The Group's", personId: null, ownerGroupId: groupId });
    expect(await base.capability.context?.(groupRun())).toMatchObject({
      followUps: [{ summary: "The Group's" }],
    });
    expect(await base.capability.context?.(groupRun())).not.toHaveProperty("stoppedCheckInSubjects");
    expect(await base.capability.context?.(groupRun(null))).toEqual({ followUps: [] });
  });

  it("are only the Case's own in its run", async () =>
  {
    const base = new Base();
    base.add({ context: "Another" });
    await base.call(caseRun(), "case_schedule_follow_up", commitment);
    expect(await base.capability.context?.(caseRun()))
      .toEqual({
        scheduledFollowUps: [{
          index: 0,
          source: "CASE",
          dueAt: commitment.dueAt,
          context: commitment.context,
        }],
      });
  });
});

describe("stop_check_ins and resume_check_ins", () =>
{
  it("change one subject, cancel its check-ins, and a stopped one is refused in any letter case", async () =>
  {
    const base = new Base();
    base.add({});
    base.add({ settings: { source: "CHECK_IN", requested: false, relevance: 0.5, subject: "dentista" } });
    expect(await base.call(conversationRun(), "stop_check_ins", { subject: "Consulta" }))
      .toEqual({ stoppedSubjects: ["Consulta"], cancelledCheckIns: 1 });
    expect(base.timers.map(({ status }) => status)).toEqual(["CANCELLED", "PENDING"]);
    expect(await base.call(conversationRun(), "schedule_check_in", { ...checkIn, subject: "CONSULTA" }))
      .toEqual({ scheduled: false, reason: "STOPPED_SUBJECT", stoppedSubjects: ["Consulta"] });
    expect(await base.capability.context?.(conversationRun())).toMatchObject({
      stoppedCheckInSubjects: ["Consulta"],
    });
    expect(await base.call(conversationRun(), "resume_check_ins", { subject: "consulta" }))
      .toEqual({ stoppedSubjects: [] });
  });

  it("refuse an unidentified participant", async () =>
  {
    await expect(new Base().call(groupRun(null), "stop_check_ins", { subject: "x" })).rejects
      .toThrow("identified Person");
  });
});

describe("insisting", () =>
{
  const participantId = "019b0000-0000-7000-8000-0000000000d1";
  const send = (unanswered: number, operationId = `send:${String(unanswered)}`) => ({
    workId: caseId,
    participantId,
    unanswered,
    operationId,
  });
  const paced = caseRun("operation:0", { settings: { intervalMinutes: 60, maximumAttempts: 2 } });

  it("allows the first message and two more with a limit of 2, and refuses the fourth", async () =>
  {
    const base = new Base();
    const answers = [];
    for (const unanswered of [0, 1, 2, 3])
    {
      answers.push(await base.capability.beforeSend?.(send(unanswered), paced));
    }
    expect(answers.slice(0, 3)).toEqual([null, null, null]);
    expect(answers[3]).toContain("PARTICIPANTS_UNRESPONSIVE");
    expect(answers[3]).toContain(
      "When a person asked for it, and not an application, tell them who did not answer before you end it, unless you already did.",
    );
  });

  it.each([{}, { intervalMinutes: 60 }])(
    "stops after three more when the application set no number: %j",
    async (settings) =>
    {
      const base = new Base();
      const unset = caseRun("operation:0", { settings });
      expect(await base.capability.beforeSend?.(send(3), unset)).toBeNull();
      expect(await base.capability.beforeSend?.(send(4), unset)).toContain(
        "got 4 messages without answering",
      );
    },
  );

  it("takes from its code the defaults that its manifest tells the application, and has none for the pace", () =>
  {
    const filled = {};
    new Ajv2020({ useDefaults: true }).validate(runtimeManifest().settings ?? false, filled);
    expect(filled).toEqual({ maximumAttempts: 3, unrequestedDailyLimit: 2 });
    expect(FollowUpSettingsSchema.parse({})).toEqual(filled);
  });

  it.each([1, 3, 5])(
    "stops at the number that the application set: %i more after the first",
    async (maximumAttempts) =>
    {
      const base = new Base();
      const set = caseRun("operation:0", { settings: { maximumAttempts } });
      expect(await base.capability.beforeSend?.(send(maximumAttempts), set)).toBeNull();
      const refused = await base.capability.beforeSend?.(send(maximumAttempts + 1), set);
      expect(refused).toContain(`got ${String(maximumAttempts + 1)} messages without answering`);
      expect(refused).toContain("Do not write to them again");
    },
  );

  it("looks at the participant again after the pace, with one timer waiting, of the work alone", async () =>
  {
    const base = new Base();
    await base.capability.beforeSend?.(send(0), paced);
    await base.capability.beforeSend?.(send(0), paced);
    await base.capability.beforeSend?.(send(1), paced);
    expect(base.timers).toMatchObject([
      { status: "CANCELLED" },
      {
        status: "PENDING",
        dueAt: "2026-12-01T13:00:00.000Z",
        workId: caseId,
        sourceId: participantId,
        personId: null,
        ownerGroupId: null,
      },
    ]);
    const due = base.timers.slice(1);
    expect(await base.capability.deliverTimers?.(due, paced, new AbortController().signal))
      .toEqual([{ timerId: due[0]?.timerId, delivery: { kind: "WAKE_WORK" } }]);
    expect(base.deliver).not.toHaveBeenCalled();
  });

  it("keeps one timer for the whole notice, due a pace after its last message, also one held a day", async () =>
  {
    const base = new Base();
    const notice = (index: number) => ({
      ...send(0, `notice:${String(index)}`),
      participantId: `person-${String(index)}`,
      notice: true,
    });
    const pending = () => base.timers.filter(({ status }) => status === "PENDING");
    for (let index = 0; index < 40; index += 1)
    {
      vi.setSystemTime(new Date(Date.parse("2026-12-01T12:00:00Z") + index * 8_000));
      expect(await base.capability.beforeSend?.(notice(index), paced)).toBeNull();
      expect(pending()).toHaveLength(1);
    }
    expect(pending()).toMatchObject([
      { dueAt: "2026-12-01T13:05:12.000Z", workId: caseId, sourceId: null, personId: null, cancelOn: [] },
    ]);
    const [first] = pending();
    if (first === undefined) throw new Error("The round has a timer");
    base.end(first.timerId, "DELIVERED");
    // The number's limit held the last one, which goes out the next day under the same operation.
    vi.setSystemTime(new Date("2026-12-02T12:00:00Z"));
    await base.capability.beforeSend?.(notice(39), paced);
    expect(pending()).toMatchObject([{ dueAt: "2026-12-02T13:00:00.000Z" }]);
  });

  it.each<[boolean, Partial<CapabilityParticipant>]>([
    // The same cases as in the test of Notice: both have the same rule of who is still missing.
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
  ])("wakes the work for a round of a notice: %s with a person %j", async (missing, change) =>
  {
    const base = new Base();
    await base.capability.beforeSend?.({ ...send(0), notice: true }, paced);
    base.people = [{
      participantId,
      personId,
      reference: "P1",
      name: "Ana",
      status: "CONTACTED",
      outcome: null,
      answer: null,
      ...change,
    }];
    const results = await base.capability.deliverTimers?.(base.timers, paced, new AbortController().signal);
    expect(results?.map(({ delivery }) => delivery))
      .toEqual([missing ? { kind: "WAKE_WORK" } : { kind: "DROPPED", reason: "NOT_RELEVANT" }]);
  });

  it("schedules nothing without a pace", async () =>
  {
    const base = new Base();
    expect(await base.capability.beforeSend?.(send(3), caseRun())).toBeNull();
    expect(base.timers).toEqual([]);
  });
});

describe("the due Follow-ups", () =>
{
  const composition = conversationRun({ kind: "COMPOSITION" });
  const signal = new AbortController().signal;

  it("drops what is over the daily limit, and one that fails does not stop the others", async () =>
  {
    const base = new Base();
    const due = [0.9, 0.8, 0.1].map((relevance) =>
      base.add({ settings: { source: "CHECK_IN", requested: false, relevance, subject: null } })
    );
    base.deliver.mockRejectedValueOnce(new Error("The model failed"))
      .mockResolvedValueOnce({ kind: "DELIVERED", conversationId });
    const results = await base.capability.deliverTimers?.(due, composition, signal);
    expect(results?.map(({ delivery }) => delivery)).toEqual([
      { kind: "RETRY" },
      { kind: "DELIVERED", conversationId },
      { kind: "DROPPED", reason: "DAILY_LIMIT" },
    ]);
  });

  it("follows the daily limit of the run's settings, and refuses one that is not a count", async () =>
  {
    const base = new Base();
    base.deliver.mockResolvedValue({ kind: "DELIVERED", conversationId });
    const due = [base.add({}), base.add({}), base.add({})];
    const reached = async (settings: CapabilityRun["settings"]): Promise<number | undefined> =>
    {
      const results = await base.capability.deliverTimers?.(due, { ...composition, settings }, signal);
      return results?.filter(({ delivery }) => delivery.kind === "DELIVERED").length;
    };
    expect(await reached({})).toBe(2);
    expect(await reached({ unrequestedDailyLimit: 3 })).toBe(3);
    expect(await reached({ unrequestedDailyLimit: 0 })).toBe(0);
    await expect(reached({ unrequestedDailyLimit: -1 })).rejects.toThrow();
  });

  it("tells the model the Follow-up, and only an unrequested one may be not relevant", async () =>
  {
    const base = new Base();
    base.deliver.mockResolvedValue({ kind: "DEFERRED" });
    const requested = { source: "CASE", requested: true, relevance: 1, subject: null };
    await base.capability.deliverTimers?.(
      [base.add({}), base.add({ settings: requested })],
      composition,
      signal,
    );
    const [unrequestedCall, requestedCall] = base.deliver.mock.calls.map(([call]) => call);
    expect(unrequestedCall?.context).toEqual({
      followUp: {
        source: "CHECK_IN",
        requested: false,
        dueAt: "2026-12-01T12:00:00Z",
        scheduledAt: "2026-11-30T12:00:00Z",
        context: "Ask how the appointment went",
      },
    });
    // A model that fills every field of the strict format still means that nothing goes out.
    const notRelevant = { decision: "NOT_RELEVANT", message: "", language: "pt-BR" };
    expect(await unrequestedCall?.message(unrequestedCall.answer.parse(notRelevant))).toBeNull();
    expect(requestedCall?.answer.safeParse(notRelevant).success).toBe(false);
    const sent = { decision: "SEND", message: "Como foi a consulta?", language: "pt-BR" };
    expect(await requestedCall?.message(requestedCall.answer.parse(sent)))
      .toEqual({ text: "Como foi a consulta?", locale: "pt-BR" });
  });
});
