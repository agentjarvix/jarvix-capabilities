import type { CapabilityRun, ParticipantReply, ParticipantReplyResult } from "@agentjarvix/sdk/capability";
import { type NoticeHost, readNotice, waitingToGoOut } from "./notice.ts";

/** What the work's end says; who confirmed and who cannot are in the participants themselves. */
const everyoneAnswered: Readonly<Record<string, string>> = {
  en: "Everyone who received the notice answered.",
  es: "Todas las personas que recibieron el aviso respondieron.",
  pt: "Todas as pessoas que receberam o aviso responderam.",
};

export function closingSummary(locale: string): string
{
  return everyoneAnswered[new Intl.Locale(locale).language]
    ?? "Everyone who received the notice answered.";
}

const questions = {
  answer: {
    type: "choice",
    instructions:
      "Someone received the notice and wrote the reply. Read the reply as an answer to lastMessage, which is the last message they got about the notice. Pick what they said. When in doubt, pick OTHER.",
    criteria: {
      CONFIRMED: "They clearly confirm what the notice asks, and ask nothing.",
      CANNOT: "They clearly say that they cannot or will not do what the notice asks, and ask nothing.",
      OTHER:
        "Anything else: a question, even together with a confirmation, a condition, a maybe, a promise to answer later, a wrong number, or a message that does not say whether they confirm.",
    },
  },
} as const;

/** Reads what someone who received the notice wrote. Only a clear answer is recorded; the rest is for the work. */
export async function readAnswer(
  host: NoticeHost,
  { workId, text, lastMessage }: ParticipantReply,
  { locale, requestContext }: CapabilityRun,
  signal: AbortSignal,
): Promise<ParticipantReplyResult>
{
  const notice = await readNotice(host, workId, requestContext);
  if (notice === null || text.trim() === "") return { action: "WAKE_WORK" };
  const classifier = await host.classifier(requestContext);
  const { answers } = await classifier.decide({
    state: { notice: notice.text, lastMessage, reply: text },
    questions,
    abortSignal: signal,
  });
  const { answer } = answers;
  if (answer.type !== "choice" || answer.choice === "OTHER") return { action: "WAKE_WORK" };
  const people = await host.participants.list(workId, requestContext);
  const waiting = await waitingToGoOut(host, people, workId, requestContext);
  return {
    action: "ANSWERED",
    answer: answer.choice,
    whenEveryoneAnswered: waiting.length > 0
      ? null
      : notice.noticeOnly
      ? { action: "CLOSE_WORK", summary: closingSummary(locale) }
      : { action: "WAKE_WORK" },
  };
}
