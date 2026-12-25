import type { TranscriptionContext } from "@agentjarvix/sdk/capability";
import type { TranscriptionHints } from "./transcription-contract.ts";

/** The most characters of recent text a transcription prompt carries: about the 223 tokens Whisper conditions on. */
export const transcriptionPromptLength = 800;

/** The transcription language of each Conversation locale; `en`, the column default, does not determine one. */
const transcriptionLanguages: Readonly<Record<string, string | undefined>> = {
  "pt-BR": "pt",
  es: "es",
  en: undefined,
};

/**
 * The hints for transcribing an audio from its Conversation: the newest texts that fit the prompt length, oldest
 * first, dropping older whole texts; a newest text longer than the whole length keeps its end.
 */
export function transcriptionHints(context: TranscriptionContext): TranscriptionHints
{
  const kept: string[] = [];
  let length = 0;
  for (const text of [...context.texts].reverse())
  {
    const separated = length === 0 ? text.length : text.length + 1;
    if (length + separated > transcriptionPromptLength)
    {
      if (kept.length === 0) kept.push(text.slice(-transcriptionPromptLength));
      break;
    }
    kept.push(text);
    length += separated;
  }
  const language = transcriptionLanguages[context.locale];
  return {
    ...(language === undefined ? {} : { language }),
    ...(kept.length === 0 ? {} : { prompt: kept.reverse().join("\n") }),
  };
}
