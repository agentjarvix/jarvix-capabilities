import type { CapabilityRun, ParticipantReply, ParticipantReplyResult } from "@agentjarvix/sdk/capability";
import { type NoticeGroups, noticeGroups, type NoticeHost, readNotice } from "./notice.ts";

/** The groups that the end of the work tells of, in this order. */
const closingGroups = ["confirmed", "cannot", "missing", "notReached"] as const;

interface ClosingTexts extends Readonly<Record<(typeof closingGroups)[number], string>>
{
  readonly unnamed: string;
}

const english: ClosingTexts = {
  confirmed: "Confirmed",
  cannot: "Cannot",
  missing: "Did not answer",
  notReached: "Not reached",
  unnamed: "someone without a name",
};
const closingTexts: Readonly<Record<string, ClosingTexts>> = {
  en: english,
  es: {
    confirmed: "Confirmaron",
    cannot: "No pueden",
    missing: "No respondieron",
    notReached: "No se pudo contactar",
    unnamed: "alguien sin nombre",
  },
  pt: {
    confirmed: "Confirmaram",
    cannot: "Não podem",
    missing: "Não responderam",
    notReached: "Não foi possível alcançar",
    unnamed: "alguém sem nome",
  },
};

/** What the work's end says, one line for each group that has someone. */
export function closingSummary(groups: NoticeGroups, locale: string): string
{
  const texts = closingTexts[new Intl.Locale(locale).language] ?? english;
  return closingGroups.filter((group) => groups[group].length > 0)
    .map((group) => `${texts[group]}: ${groups[group].map(({ name }) => name ?? texts.unnamed).join(", ")}.`)
    .join("\n");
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
  { workId, participantId, text, lastMessage }: ParticipantReply,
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
  const { choice } = answer;
  // This answer is saved with the end that it brings, so the list does not have it yet.
  const people = (await host.participants.list(workId, requestContext))
    .map((person) => person.participantId === participantId ? { ...person, answer: choice } : person);
  const groups = await noticeGroups(host, people, workId, requestContext);
  return {
    action: "ANSWERED",
    answer: choice,
    whenEveryoneAnswered: groups.waitingToGoOut.length > 0
      ? null
      : notice.noticeOnly
      ? { action: "CLOSE_WORK", summary: closingSummary(groups, locale) }
      : { action: "WAKE_WORK" },
  };
}
