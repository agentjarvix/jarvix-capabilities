import type {
  CapabilityHost,
  CapabilityParticipant,
  CapabilityRun,
  JsonObject,
} from "@agentjarvix/sdk/capability";
import type { RequestContext } from "@mastra/core/request-context";
import { z } from "zod";

/** Where each person's name goes in the text. */
export const namePlaceholder = "{name}";
/**
 * Where the name of whom the agent writes for goes. The Runtime writes it when the notice goes out, and refuses a notice
 * without it.
 */
export const requesterPlaceholder = "{{requester}}";

const noticeKey = "notice";

/** The one notice of a work: the text everyone gets and whether it is all that the work has to do. */
const NoticeSchema = z.strictObject({
  text: z.string().min(1),
  noticeOnly: z.boolean(),
});
export type Notice = z.infer<typeof NoticeSchema>;

export type NoticeHost = Pick<CapabilityHost, "classifier" | "data" | "participants" | "timers">;

export async function readNotice(
  { data }: Pick<NoticeHost, "data">,
  workId: string,
  requestContext: RequestContext,
): Promise<Notice | null>
{
  return NoticeSchema.nullable().parse(await data.read(noticeKey, { workId }, requestContext));
}

/** The first notice of a work stays: everyone in it gets the same text. */
export async function keepNotice(
  host: Pick<NoticeHost, "data">,
  workId: string,
  notice: Notice,
  requestContext: RequestContext,
): Promise<Notice>
{
  const kept = await readNotice(host, workId, requestContext);
  if (kept !== null) return kept;
  await host.data.write(noticeKey, { workId }, notice, requestContext);
  return notice;
}

/** Null outside a work. */
export function noticeWork({ kind, owner }: CapabilityRun): string | null
{
  return kind === "WORK" && "workId" in owner ? owner.workId : null;
}

/** The text for one person. Without a name, the greeting stays without it. */
export function noticeFor(text: string, name: string | null): string
{
  if (name !== null) return text.replaceAll(namePlaceholder, () => name);
  return text.replace(/^\{name\}[,!:]?\s*/u, "").replaceAll(/\s*\{name\}/gu, "").trim();
}

/** Who the notice is for, each person in one group. */
export interface NoticeGroups
{
  readonly waitingToGoOut: readonly CapabilityParticipant[];
  readonly confirmed: readonly CapabilityParticipant[];
  readonly cannot: readonly CapabilityParticipant[];
  /** They got the notice and neither confirmed nor said that they cannot. */
  readonly missing: readonly CapabilityParticipant[];
  /** The notice could not go out to them, or whoever answers says that it is not their number. */
  readonly notReached: readonly CapabilityParticipant[];
}

function groupOf(
  { answer, outcome, status }: CapabilityParticipant,
  timerPending: boolean,
): keyof NoticeGroups
{
  if (outcome === "WRONG_NUMBER" || outcome === "CLOSED" || status === "UNREACHABLE") return "notReached";
  if (answer === "CONFIRMED") return "confirmed";
  if (answer === "CANNOT" || outcome === "REFUSED") return "cannot";
  if (status !== "WAITING") return "missing";
  return timerPending ? "waitingToGoOut" : "notReached";
}

/**
 * They got the notice and still did not say whether they confirm, so the work may insist with them; not with who no
 * longer takes part. Follow-up's round of a notice has the same rule, and each package tests the same cases.
 */
export function isMissing(person: CapabilityParticipant): boolean
{
  return person.status !== "RELEASED" && groupOf(person, false) === "missing";
}

/**
 * Everyone the notice was scheduled for: another participant of the work is in no group. The timer of one that just
 * went out stays pending until the sweep saves it, so whoever was already contacted is not waiting.
 */
export async function noticeGroups(
  { timers }: Pick<NoticeHost, "timers">,
  people: readonly CapabilityParticipant[],
  workId: string,
  requestContext: RequestContext,
): Promise<NoticeGroups>
{
  const pending = new Map(
    (await timers.list(workId, requestContext)).map((
      { sourceId, status },
    ) => [sourceId, status === "PENDING"]),
  );
  const inGroup = (group: keyof NoticeGroups): readonly CapabilityParticipant[] =>
    people.filter((person) =>
    {
      const timerPending = pending.get(person.participantId);
      return timerPending !== undefined && groupOf(person, timerPending) === group;
    });
  return {
    waitingToGoOut: inGroup("waitingToGoOut"),
    confirmed: inGroup("confirmed"),
    cannot: inGroup("cannot"),
    missing: inGroup("missing"),
    notReached: inGroup("notReached"),
  };
}

function references(people: readonly CapabilityParticipant[]): readonly string[]
{
  return people.map(({ reference }) => reference);
}

/** The notice as the work's model sees it: what was sent, and each person in the group they are in now. */
export async function noticeContext(host: NoticeHost, run: CapabilityRun): Promise<JsonObject>
{
  const workId = noticeWork(run);
  if (workId === null) return {};
  const notice = await readNotice(host, workId, run.requestContext);
  if (notice === null) return {};
  const people = await host.participants.list(workId, run.requestContext);
  const groups = await noticeGroups(host, people, workId, run.requestContext);
  return {
    notice: {
      text: notice.text,
      waitingToGoOut: references(groups.waitingToGoOut),
      confirmed: references(groups.confirmed),
      cannot: references(groups.cannot),
      missing: references(groups.missing),
      notReached: references(groups.notReached),
    },
  };
}
