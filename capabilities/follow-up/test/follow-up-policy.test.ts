import { describe, expect, it } from "vitest";
import { decideFollowUps, type FollowUp } from "../src/follow-up-policy.ts";

const timeZone = "America/Sao_Paulo";
// 12:00 in São Paulo, UTC-3.
const noon = new Date("2026-12-01T15:00:00Z");

function followUp(index: number, change: object = {}, dueAt = "2026-12-01T12:00:00Z"): FollowUp
{
  const settings = { source: "CHECK_IN", requested: false, relevance: 0.5, subject: null, ...change };
  return { timerId: String(index), dueAt, settings };
}

function verdicts(
  due: readonly FollowUp[],
  deliveredUnrequestedAt: readonly string[] = [],
  now = noon,
  zone = timeZone,
  unrequestedDailyLimit = 2,
)
{
  return decideFollowUps(due, { timeZone: zone, deliveredUnrequestedAt, unrequestedDailyLimit }, now).map((
    { verdict },
  ) => verdict);
}

describe("decideFollowUps", () =>
{
  it("delivers a requested Follow-up whatever the limit, and never counts it", () =>
  {
    const due = [
      followUp(1),
      followUp(2),
      followUp(3, { requested: true }),
      followUp(4, { requested: true }),
    ];
    expect(verdicts(due)).toEqual(["DELIVER", "DELIVER", "DELIVER", "DELIVER"]);
    expect(verdicts(due, ["2026-12-01T11:30:00Z", "2026-12-01T12:30:00Z"]))
      .toEqual(["DROP_DAILY_LIMIT", "DROP_DAILY_LIMIT", "DELIVER", "DELIVER"]);
  });

  it.each(["2026-12-01T02:30:00Z", "2026-12-01T10:59:00Z", "2026-12-01T23:00:00Z"])(
    "has no window: %s",
    (now) =>
    {
      expect(verdicts([followUp(1)], [], new Date(now))).toEqual(["DELIVER"]);
    },
  );

  it("keeps the most relevant two and drops the others, breaking ties by the earliest due", () =>
  {
    expect(verdicts([
      followUp(1, { relevance: 0.2 }),
      followUp(2, { relevance: 0.9 }),
      followUp(3, {}, "2026-12-01T14:00:00Z"),
      followUp(4, {}, "2026-12-01T13:00:00Z"),
    ])).toEqual(["DROP_DAILY_LIMIT", "DELIVER", "DROP_DAILY_LIMIT", "DELIVER"]);
  });

  it("counts the unrequested Follow-ups already delivered on the same local day only", () =>
  {
    const due = [followUp(1, { relevance: 0.9 }), followUp(2, { relevance: 0.8 })];
    // 02:00Z is 23:00 on 30 November in São Paulo, so only 11:30Z counts.
    expect(verdicts(due, ["2026-12-01T11:30:00Z", "2026-12-01T02:00:00Z"])).toEqual([
      "DELIVER",
      "DROP_DAILY_LIMIT",
    ]);
  });

  it.each([[0, 0], [1, 1], [3, 3]])("delivers at most the application's own limit: %d", (limit, delivered) =>
  {
    const due = [1, 2, 3, 4].map((index) => followUp(index));
    const kept = verdicts([...due, followUp(5, { requested: true })], [], noon, timeZone, limit);
    expect(kept.filter((verdict) => verdict === "DELIVER")).toHaveLength(delivered + 1);
    expect(kept.at(-1)).toBe("DELIVER");
  });

  it("reads the day of the limit in the audience's timezone", () =>
  {
    const delivered = ["2026-12-01T02:00:00Z", "2026-12-01T03:00:00Z"];
    expect(verdicts([followUp(1)], delivered, noon, "Europe/Lisbon")).toEqual(["DROP_DAILY_LIMIT"]);
    expect(verdicts([followUp(1), followUp(2)], delivered)).toEqual(["DELIVER", "DROP_DAILY_LIMIT"]);
  });
});
