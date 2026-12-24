/** What a transcription may be told: the audio's language and a vocabulary prompt from its Conversation. */
export interface TranscriptionHints
{
  readonly language?: string;
  readonly prompt?: string;
}
