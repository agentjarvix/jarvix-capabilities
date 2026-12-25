import type { CapabilityRun, DueTimer, TimerDelivery, TimerResult } from "@agentjarvix/sdk/capability";
import { insistenceOf } from "./insist-missing.ts";
import { isMissing, noticeFor, type NoticeHost, readNotice } from "./notice.ts";

/**
 * Whether another message that insists still goes out after this one. By its time, as the ones that the same sweep
 * already handled stay pending until it saves them.
 */
async function othersFollow(
  { timers }: Pick<NoticeHost, "timers">,
  { dueAt }: DueTimer,
  workId: string,
  { requestContext }: CapabilityRun,
): Promise<boolean>
{
  return (await timers.list(workId, requestContext)).some((other) =>
    other.status === "PENDING" && insistenceOf(other) !== null && Date.parse(other.dueAt) > Date.parse(dueAt)
  );
}

async function deliver(
  host: NoticeHost,
  timer: DueTimer,
  run: CapabilityRun,
  signal: AbortSignal,
): Promise<TimerDelivery>
{
  const { workId, sourceId, idempotencyKey } = timer;
  if (workId === null) throw new Error("A notice belongs to a work");
  const { requestContext } = run;
  const notice = await readNotice(host, workId, requestContext);
  const person = (await host.participants.list(workId, requestContext))
    .find(({ participantId }) => participantId === sourceId);
  // Erased since then, with what the work kept of them.
  if (notice === null || person === undefined) return { kind: "DROPPED", reason: "NOT_RELEVANT" };
  const insistence = insistenceOf(timer);
  // Answered since then.
  if (insistence !== null && !isMissing(person)) return { kind: "DROPPED", reason: "NOT_RELEVANT" };
  const sent = await host.participants.sendNotice(
    {
      workId,
      participantId: person.participantId,
      text: noticeFor(insistence ?? notice.text, person.name),
      operationId: idempotencyKey,
    },
    requestContext,
    signal,
  );
  switch (sent.status)
  {
    case "SENT":
    case "UNCONFIRMED":
      return { kind: "DELIVERED", conversationId: sent.conversationId };
    case "DEFERRED":
      return { kind: "DEFERRED", until: sent.retryAt };
    case "REFUSED":
      // At the limit of insisting many are refused together: the last one wakes the work, once for all of them.
      return insistence !== null && await othersFollow(host, timer, workId, run)
        ? { kind: "DROPPED", reason: "NOT_RELEVANT" }
        : { kind: "WAKE_WORK" };
    case "NOT_SENT":
      // They did not get it: the work decides what to do about them.
      return { kind: "WAKE_WORK" };
  }
}

/** Sends the due notices one after another; one that fails is tried again later and does not stop the others. */
export async function deliverNotices(
  host: NoticeHost,
  due: readonly DueTimer[],
  run: CapabilityRun,
  signal: AbortSignal,
): Promise<readonly TimerResult[]>
{
  const results: TimerResult[] = [];
  for (const timer of due)
  {
    signal.throwIfAborted();
    try
    {
      results.push({ timerId: timer.timerId, delivery: await deliver(host, timer, run, signal) });
    }
    catch
    {
      signal.throwIfAborted();
      results.push({ timerId: timer.timerId, delivery: { kind: "RETRY" } });
    }
  }
  return results;
}
