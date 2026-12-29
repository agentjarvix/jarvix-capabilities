import {
  type CapabilityHost,
  CapabilityManifestSchema,
  type CapabilityMediaReading,
  MediaInferenceError,
  runtimeExtensionKey,
  type WorkersAi,
} from "@agentjarvix/sdk/capability";
import { RequestContext } from "@mastra/core/request-context";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import manifest from "../plugin.json" with { type: "json" };
import mediaReading from "../src/index.ts";

const requestContext = new RequestContext();
const docling = { DOCLING_URL: "http://docling.invalid", DOCLING_API_KEY: "controlled-key" };

async function* chunks(): AsyncGenerator<Uint8Array>
{
  await Promise.resolve();
  yield new Uint8Array([1, 2, 3]);
}

function reading(workersAi: WorkersAi): CapabilityMediaReading
{
  const host = z.custom<CapabilityHost>().parse({ name: "media-reading", environment: docling, workersAi });
  const parts = mediaReading(host).mediaReading?.({
    kind: "CONVERSATION",
    scope: "PRIVATE",
    ownConversation: true,
    identifiedSpeaker: false,
    personId: null,
    externalPersonId: null,
    tenantId: "019b0000-0000-7000-8000-000000000001",
    owner: { conversationId: "019b0000-0000-7000-8000-000000000002" },
    workCapability: null,
    wakeId: null,
    locale: "pt-BR",
    timeZone: "America/Sao_Paulo",
    timerBinding: null,
    settings: {},
    requestContext,
  });
  if (parts === undefined) throw new Error("The capability reads no media");
  return parts;
}

afterEach(() => vi.restoreAllMocks());

it("declares a valid manifest", () =>
{
  expect(CapabilityManifestSchema.parse(manifest).extensions[runtimeExtensionKey]).toMatchObject({
    modelAliases: ["audio", "photos"],
    needsWork: false,
  });
});

it("reads an audio and a photo with the application's account and model of each one", async () =>
{
  const workersAi = vi.fn<WorkersAi>((alias) =>
    Promise.resolve({ accountId: `${alias}-account`, apiKey: `${alias}-key`, model: `${alias}-model` })
  );
  const calls: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, options) =>
  {
    const authorization = new Headers(options?.headers).get("authorization") ?? "";
    calls.push(`${String(url instanceof Request ? url.url : url)} ${authorization}`);
    await new Response(options?.body).text();
    return Response.json({ success: true, result: { text: "Oi", response: "Uma foto" } });
  });
  const media = reading(workersAi);
  const signal = new AbortController().signal;
  await expect(media.transcribe(chunks(), signal, { locale: "pt-BR", texts: [] })).resolves.toBe("Oi");
  await expect(media.describe(chunks(), "image/png", signal)).resolves.toBe("Uma foto");
  const base = "https://api.cloudflare.com/client/v4/accounts";
  expect(calls).toEqual([
    `${base}/audio-account/ai/run/audio-model Bearer audio-key`,
    `${base}/photos-account/ai/run/photos-model Bearer photos-key`,
  ]);
  expect(workersAi.mock.calls.every(([, context]) => context === requestContext)).toBe(true);
});

it.each([
  ["# Fatura\n\nTotal: R$ 120,00", "# Fatura\n\nTotal: R$ 120,00"],
  ["# Metadata\n\n<!-- image -->", null],
])("returns the text of a PDF and refuses one without text", async (markdown, expected) =>
{
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, options) =>
  {
    if (options?.body !== undefined) await new Response(options.body).text();
    return String(url instanceof Request ? url.url : url).includes("/v1/result/")
      ? Response.json({ status: "success", document: { md_content: markdown } })
      : Response.json({ task_id: "task", task_status: "success" });
  });
  const converted = reading(vi.fn()).convertPdf(chunks(), new AbortController().signal);
  if (expected === null) await expect(converted).rejects.toBeInstanceOf(MediaInferenceError);
  else await expect(converted).resolves.toBe(expected);
});

it("does not start without Docling", () =>
{
  expect(() => mediaReading(z.custom<CapabilityHost>().parse({ environment: {} }))).toThrow("DOCLING_URL");
});
