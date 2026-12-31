import { MediaInferenceError, type WorkersAiRequest } from "@agentjarvix/sdk/capability";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { CloudflareMediaInference } from "../src/media-inference.ts";

async function* chunks(): AsyncGenerator<Uint8Array>
{
  await Promise.resolve();
  yield new Uint8Array([1]);
  yield new Uint8Array([2, 3, 4, 5]);
}

/** The Runtime's side of the call: it keeps what was sent and gives the same answer to each. */
class FakeWorkersAi
{
  readonly bodies: string[] = [];
  readonly requests: WorkersAiRequest[] = [];

  constructor(private readonly answer: unknown)
  {}

  async run(request: WorkersAiRequest): Promise<unknown>
  {
    this.requests.push(request);
    const sent: Uint8Array[] = [];
    for await (const chunk of request.body) sent.push(chunk);
    this.bodies.push(Buffer.concat(sent).toString("utf8"));
    return this.answer;
  }
}

it("streams audio as the documented JSON payload and validates transcription", async () =>
{
  // A 440 Hz tone made with ffmpeg. The transcription is faked, so it needs no voice.
  const fixture = new URL("./fixtures/tone.ogg", import.meta.url);
  const expectedBytes = await readFile(fixture);
  const transcript = "Troco o disjuntor. Fica cento e oitenta reais. Posso ir amanhã às nove.";
  const workersAi = new FakeWorkersAi({ success: true, result: { text: transcript } });
  const inference = new CloudflareMediaInference(workersAi);
  const audio = createReadStream(fixture, { highWaterMark: 257 });
  const { signal } = new AbortController();
  expect(await inference.transcribe(audio, signal, {})).toBe(transcript);
  expect(workersAi.bodies.map((body): unknown => JSON.parse(body))).toEqual([
    { audio: expectedBytes.toString("base64") },
  ]);
  expect(workersAi.requests).toMatchObject([{ contentType: "application/json", signal }]);
});

it("sends the language and prompt before the streamed audio only when given, as valid JSON", async () =>
{
  const workersAi = new FakeWorkersAi({ success: true, result: { text: "Gesso acartonado" } });
  const inference = new CloudflareMediaInference(workersAi);
  const prompt = "Ele disse \"gesso acartonado\"\nE placa cimentícia";
  await inference.transcribe(chunks(), new AbortController().signal, { language: "pt", prompt });
  await inference.transcribe(chunks(), new AbortController().signal, { prompt });
  await inference.transcribe(chunks(), new AbortController().signal, {});
  const audio = Buffer.from([1, 2, 3, 4, 5]).toString("base64");
  expect(workersAi.bodies.map((body): unknown => JSON.parse(body))).toEqual([
    { language: "pt", initial_prompt: prompt, audio },
    { initial_prompt: prompt, audio },
    { audio },
  ]);
});

it("asks for the visible text before the description, with room for both, beside the streamed image", async () =>
{
  const read = "Text: Lead João: quinta 9h. Image: a chat.";
  const workersAi = new FakeWorkersAi({ success: true, result: { response: read } });
  const inference = new CloudflareMediaInference(workersAi);
  await expect(inference.describe(chunks(), "image/png", new AbortController().signal)).resolves.toBe(read);
  expect(workersAi.bodies.map((body): unknown => JSON.parse(body))).toEqual([{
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
  }]);
});

it.each([
  ["with no words", { success: true, result: { text: " ", response: " " } }],
  ["that failed", { success: false, result: null }],
  ["that is not one", null],
])("marks the file as unread for an answer %s", async (_what, answer) =>
{
  const inference = new CloudflareMediaInference(new FakeWorkersAi(answer));
  const { signal } = new AbortController();
  await expect(inference.transcribe(chunks(), signal, {})).rejects.toBeInstanceOf(MediaInferenceError);
  await expect(inference.describe(chunks(), "image/jpeg", signal)).rejects.toBeInstanceOf(
    MediaInferenceError,
  );
});

it("passes on what the Runtime throws, as it is", async () =>
{
  const refused = new MediaInferenceError("controlled refusal");
  const inference = new CloudflareMediaInference({ run: () => Promise.reject(refused) });
  await expect(inference.transcribe(chunks(), new AbortController().signal, {})).rejects.toBe(refused);
});
