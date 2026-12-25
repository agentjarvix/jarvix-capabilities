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
/** Where the name of who asks goes. The Runtime writes it when the notice goes out, and refuses a notice without it. */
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

/** Null outside a work, and in one that a capability opened, such as a message to someone. */
export function noticeWork({ kind, owner, workCapability }: CapabilityRun): string | null
{
  return kind === "WORK" && workCapability === null && "workId" in owner ? owner.workId : null;
}

/** The text for one person. Without a name, the greeting stays without it. */
export function noticeFor(text: string, name: string | null): string
{
  if (name !== null) return text.replaceAll(namePlaceholder, () => name);
  return text.replace(/^\{name\}[,!:]?\s*/u, "").replaceAll(/\s*\{name\}/gu, "").trim();
}

/**
 * The participants the notice still has to go out to. The timer of one that just went out stays pending until the sweep
 * saves it, so whoever was already contacted is not waiting.
 */
export async function waitingToGoOut(
  { timers }: Pick<NoticeHost, "timers">,
  people: readonly CapabilityParticipant[],
  workId: string,
  requestContext: RequestContext,
): Promise<readonly CapabilityParticipant[]>
{
  const pending = new Set(
    (await timers.list(workId, requestContext)).filter(({ status }) => status === "PENDING")
      .map(({ sourceId }) => sourceId),
  );
  return people.filter(({ participantId, status }) => status === "WAITING" && pending.has(participantId));
}

/** The notice as the work's model sees it: what was sent, to whom it still has to go out and what each one answered. */
export async function noticeContext(host: NoticeHost, run: CapabilityRun): Promise<JsonObject>
{
  const workId = noticeWork(run);
  if (workId === null) return {};
  const notice = await readNotice(host, workId, run.requestContext);
  if (notice === null) return {};
  const people = await host.participants.list(workId, run.requestContext);
  const waiting = await waitingToGoOut(host, people, workId, run.requestContext);
  return {
    notice: {
      text: notice.text,
      waitingToGoOut: waiting.map(({ reference }) => reference),
      confirmed: people.filter(({ answer }) => answer === "CONFIRMED").map(({ reference }) => reference),
      cannot: people.filter(({ answer }) => answer === "CANNOT").map(({ reference }) => reference),
    },
  };
}
