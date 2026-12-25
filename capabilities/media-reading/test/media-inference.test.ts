import { MediaInferenceError } from "@agentjarvix/sdk/capability";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { afterEach, expect, it, vi } from "vitest";
import { CloudflareMediaInference } from "../src/media-inference.ts";

async function* chunks(): AsyncGenerator<Uint8Array>
{
  await Promise.resolve();
  yield new Uint8Array([1]);
  yield new Uint8Array([2, 3, 4, 5]);
}

afterEach(() => vi.restoreAllMocks());

it("streams audio as the documented JSON payload and validates transcription", async () =>
{
  // Synthetic Portuguese speech with a distinct service, price and time in that order.
  const fixture = new URL("./fixtures/provider-voice.ogg", import.meta.url);
  const expectedBytes = await readFile(fixture);
  const transcript = "Troco o disjuntor. Fica cento e oitenta reais. Posso ir amanhã às nove.";
  let body = "";
  const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, options) =>
  {
    if (!(options?.body instanceof ReadableStream)) throw new Error("Expected streaming body");
    body = await new Response(options.body).text();
    return Response.json({ success: true, result: { text: transcript } });
  });
  const inference = new CloudflareMediaInference({
    accountId: "account",
    apiKey: "key",
    model: "@cf/openai/whisper-large-v3-turbo",
  });
  const audio = createReadStream(fixture, { highWaterMark: 257 });
  expect(await inference.transcribe(audio, new AbortController().signal, {})).toBe(transcript);
  expect(JSON.parse(body)).toEqual({ audio: expectedBytes.toString("base64") });
  expect(fetch.mock.calls[0]?.[0]).toContain("whisper-large-v3-turbo");
});

it("sends the language and prompt before the streamed audio only when given, as valid JSON", async () =>
{
  const bodies: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, options) =>
  {
    if (!(options?.body instanceof ReadableStream)) throw new Error("Expected streaming body");
    bodies.push(await new Response(options.body).text());
    return Response.json({ success: true, result: { text: "Gesso acartonado" } });
  });
  const inference = new CloudflareMediaInference({ accountId: "account", apiKey: "key", model: "whisper" });
  const prompt = "Ele disse \"gesso acartonado\"\nE placa cimentícia";
  await inference.transcribe(chunks(), new AbortController().signal, { language: "pt", prompt });
  await inference.transcribe(chunks(), new AbortController().signal, { prompt });
  await inference.transcribe(chunks(), new AbortController().signal, {});
  const audio = Buffer.from([1, 2, 3, 4, 5]).toString("base64");
  expect(bodies.map((body): unknown => JSON.parse(body))).toEqual([
    { language: "pt", initial_prompt: prompt, audio },
    { initial_prompt: prompt, audio },
    { audio },
  ]);
});

it("streams image bytes as a data URI in messages and rejects invalid model output", async () =>
{
  let body = "";
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, options) =>
  {
    if (!(options?.body instanceof ReadableStream)) throw new Error("Expected streaming body");
    body = await new Response(options.body).text();
    return Response.json({ success: true, result: { response: " " } });
  });
  const inference = new CloudflareMediaInference({
    accountId: "account",
    apiKey: "key",
    model: "@cf/openai/whisper-large-v3-turbo",
  });
  await expect(inference.describe(chunks(), "image/jpeg", new AbortController().signal)).rejects.toThrow();
  expect(body).toContain("data:image/jpeg;base64,AQIDBAU=");
  expect(JSON.parse(body)).toHaveProperty("messages");
});

it("asks for the visible text before the description, with room for both, beside the streamed image", async () =>
{
  let body = "";
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, options) =>
  {
    if (!(options?.body instanceof ReadableStream)) throw new Error("Expected streaming body");
    body = await new Response(options.body).text();
    return Response.json({
      success: true,
      result: { response: "Text: Lead João: quinta 9h. Image: a chat." },
    });
  });
  const inference = new CloudflareMediaInference({
    accountId: "account",
    apiKey: "key",
    model: "@cf/openai/whisper-large-v3-turbo",
  });
  await expect(inference.describe(chunks(), "image/png", new AbortController().signal)).resolves.toBe(
    "Text: Lead João: quinta 9h. Image: a chat.",
  );
  expect(JSON.parse(body)).toEqual({
    messages: [{
      role: "user",
      content: [
        {
          type: "text",
          text:
            "First transcribe all visible text exactly as written, including names, each message, amounts and "
            + "dates. Then describe the image.",
        },
        { type: "image_url", image_url: { url: "data:image/png;base64,AQIDBAU=" } },
      ],
    }],
    max_tokens: 1024,
  });
});

it("rejects unsuccessful responses and does not call an already aborted request", async () =>
{
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 503 }));
  const inference = new CloudflareMediaInference({
    accountId: "account",
    apiKey: "key",
    model: "@cf/openai/whisper-large-v3-turbo",
  });
  await expect(inference.transcribe(chunks(), new AbortController().signal, {})).rejects.toThrow("503");
  await expect(inference.describe(chunks(), "image/jpeg", new AbortController().signal)).rejects
    .toBeInstanceOf(
      MediaInferenceError,
    );
  const controller = new AbortController();
  controller.abort();
  await expect(inference.transcribe(chunks(), controller.signal, {})).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("retains network error causes and does not disguise programming failures or aborts", async () =>
{
  const networkError = new TypeError("controlled network failure");
  const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(networkError);
  const inference = new CloudflareMediaInference({ accountId: "account", apiKey: "key", model: "whisper" });
  await expect(inference.transcribe(chunks(), new AbortController().signal, {})).rejects.toMatchObject({
    cause: networkError,
  });
  const programmingError = new Error("controlled program failure");
  fetch.mockRejectedValueOnce(programmingError);
  await expect(inference.transcribe(chunks(), new AbortController().signal, {})).rejects.toBe(
    programmingError,
  );
  const controller = new AbortController();
  const abortReason = new Error("controlled abort");
  fetch.mockImplementationOnce(() =>
  {
    controller.abort(abortReason);
    return Promise.reject(new TypeError("aborted request"));
  });
  await expect(inference.transcribe(chunks(), controller.signal, {})).rejects.toBe(abortReason);
});
