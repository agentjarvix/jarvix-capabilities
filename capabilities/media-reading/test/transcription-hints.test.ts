import { expect, it } from "vitest";
import { transcriptionHints, transcriptionPromptLength } from "../src/transcription-hints.ts";

it("keeps the newest whole texts within the prompt length, oldest first, and the end of a longer newest text", () =>
{
  const older = "a".repeat(500);
  const middle = "b".repeat(200);
  const newest = "c".repeat(299);
  // 200 + 1 + 299 + 1 + 500 exceeds the length: the oldest whole text is dropped, not cut.
  expect(transcriptionHints({ locale: "pt-BR", texts: [older, middle, newest] }).prompt)
    .toBe(`${middle}\n${newest}`);
  expect(transcriptionHints({ locale: "pt-BR", texts: [middle, newest] }).prompt).toBe(
    `${middle}\n${newest}`,
  );
  const long = `start${"d".repeat(transcriptionPromptLength)}end`;
  expect(transcriptionHints({ locale: "pt-BR", texts: [middle, long] }).prompt)
    .toBe(long.slice(-transcriptionPromptLength));
});

it("maps the Conversation locale to a transcription language and omits what it cannot determine", () =>
{
  expect(transcriptionHints({ locale: "pt-BR", texts: [] })).toEqual({ language: "pt" });
  expect(transcriptionHints({ locale: "es", texts: ["Hola"] })).toEqual({ language: "es", prompt: "Hola" });
  expect(transcriptionHints({ locale: "en", texts: [] })).toEqual({});
});
