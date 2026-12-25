import type { CapabilityRun, DueTimer, TimerDelivery, TimerResult } from "@agentjarvix/sdk/capability";
import { noticeFor, type NoticeHost, readNotice } from "./notice.ts";

async function deliver(
  host: NoticeHost,
  { workId, sourceId, idempotencyKey }: DueTimer,
  run: CapabilityRun,
  signal: AbortSignal,
): Promise<TimerDelivery>
{
  if (workId === null) throw new Error("A notice belongs to a work");
  const { requestContext } = run;
  const notice = await readNotice(host, workId, requestContext);
  const person = (await host.participants.list(workId, requestContext))
    .find(({ participantId }) => participantId === sourceId);
  // Erased since then, with what the work kept of them.
  if (notice === null || person === undefined) return { kind: "DROPPED", reason: "NOT_RELEVANT" };
  const sent = await host.participants.sendNotice(
    {
      workId,
      participantId: person.participantId,
      text: noticeFor(notice.text, person.name),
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
    case "NOT_SENT":
    case "REFUSED":
      // This person will not answer what they did not get: the work decides what to do about them.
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
