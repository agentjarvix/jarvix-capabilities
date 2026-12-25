import { MediaInferenceError, type WorkersAiModel } from "@agentjarvix/sdk/capability";
import { z } from "zod";
import { streamBase64Json } from "./media-stream.ts";
import type { TranscriptionHints } from "./transcription-contract.ts";

interface StreamingRequestInit extends RequestInit
{
  readonly duplex: "half";
}

const TranscriptionResponseSchema = z.object({
  success: z.literal(true),
  result: z.object({ text: z.string().regex(/\S/u) }),
});
const VisionResponseSchema = z.object({
  success: z.literal(true),
  result: z.object({ response: z.string().regex(/\S/u) }),
});
/** What the image says comes first: a screenshot's names, messages, amounts and dates are what it carries. */
const VISION_PROMPT =
  "First transcribe all visible text exactly as written, including names, each message, amounts and "
  + "dates. Then describe the image.";
/**
 * Room for a full screenshot's text and its description. Workers AI documents `max_tokens` with a default of 256 and
 * no maximum besides the model's 128,000-token context window.
 */
const VISION_MAX_TOKENS = 1024;
/** The request fields before the streamed audio: the language and prompt only when given, JSON-encoded. */
export function transcriptionPrefix(hints: TranscriptionHints): string
{
  const fields = JSON.stringify({
    ...(hints.language === undefined ? {} : { language: hints.language }),
    ...(hints.prompt === undefined ? {} : { initial_prompt: hints.prompt }),
  });
  return (fields === "{}" ? "{" : fields.slice(0, -1) + ",") + "\"audio\":\"";
}

/** Workers AI streaming transport; bytes are encoded incrementally. */
export class CloudflareMediaInference
{
  constructor(private readonly workersAi: WorkersAiModel)
  {}

  async transcribe(
    chunks: AsyncIterable<Uint8Array>,
    signal: AbortSignal,
    hints: TranscriptionHints,
  ): Promise<string>
  {
    const response = await this.request(
      chunks,
      transcriptionPrefix(hints),
      "\"}",
      signal,
    );
    const parsed = TranscriptionResponseSchema.safeParse(response);
    if (!parsed.success)
    {
      throw new MediaInferenceError("Invalid transcription response", { cause: parsed.error });
    }
    return parsed.data.result.text;
  }

  async describe(chunks: AsyncIterable<Uint8Array>, contentType: string, signal: AbortSignal): Promise<string>
  {
    const dataPrefix = `data:${contentType};base64,`;
    const prefix = JSON.stringify({
      messages: [{
        role: "user",
        content: [
          { type: "text", text: VISION_PROMPT },
          { type: "image_url", image_url: { url: dataPrefix } },
        ],
      }],
      max_tokens: VISION_MAX_TOKENS,
    });
    const marker = JSON.stringify(dataPrefix);
    const index = prefix.indexOf(marker);
    if (index < 0) throw new Error("Image request cannot be encoded");
    const response = await this.request(
      chunks,
      prefix.slice(0, index) + marker.slice(0, -1),
      marker.slice(-1) + prefix.slice(index + marker.length),
      signal,
    );
    const parsed = VisionResponseSchema.safeParse(response);
    if (!parsed.success) throw new MediaInferenceError("Invalid vision response", { cause: parsed.error });
    return parsed.data.result.response;
  }

  private async request(
    chunks: AsyncIterable<Uint8Array>,
    prefix: string,
    suffix: string,
    signal: AbortSignal,
  ): Promise<unknown>
  {
    const encoder = new TextEncoder();
    async function* encoded(): AsyncGenerator<Uint8Array>
    {
      for await (const text of streamBase64Json(chunks, prefix, suffix)) yield encoder.encode(text);
    }
    return this.send(`run/${this.workersAi.model}`, "application/json", encoded(), signal);
  }

  private async send(
    path: string,
    contentType: string,
    iterator: AsyncGenerator<Uint8Array>,
    signal: AbortSignal,
  ): Promise<unknown>
  {
    signal.throwIfAborted();
    const body = new ReadableStream<Uint8Array>({
      async pull(controller)
      {
        try
        {
          const next = await iterator.next();
          if (next.done) controller.close();
          else controller.enqueue(next.value);
        }
        catch (error)
        {
          controller.error(error);
        }
      },
      async cancel()
      {
        await iterator.return(undefined);
      },
    });
    const options: StreamingRequestInit = {
      method: "POST",
      headers: { authorization: `Bearer ${this.workersAi.apiKey}`, "content-type": contentType },
      body,
      duplex: "half",
      signal,
    };
    let response: Response;
    try
    {
      response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${
          encodeURIComponent(this.workersAi.accountId)
        }/ai/${path}`,
        options,
      );
    }
    catch (error)
    {
      signal.throwIfAborted();
      if (!(error instanceof TypeError)) throw error;
      throw new MediaInferenceError("Workers AI media request unavailable", { cause: error });
    }
    if (!response.ok)
    {
      throw new MediaInferenceError(`Workers AI media request failed with status ${String(response.status)}`);
    }
    try
    {
      return await response.json();
    }
    catch (error)
    {
      signal.throwIfAborted();
      if (!(error instanceof SyntaxError)) throw error;
      throw new MediaInferenceError("Workers AI media response is not valid JSON", { cause: error });
    }
  }
}
