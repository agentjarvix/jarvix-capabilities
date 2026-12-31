import type { LanguageModelV3, LanguageModelV3StreamPart } from "@ai-sdk/provider";
import { Agent } from "@mastra/core/agent";
import { Mastra } from "@mastra/core/mastra";
import { RequestContext } from "@mastra/core/request-context";
import { InMemoryStore } from "@mastra/core/storage";
import { createMockModel } from "@mastra/core/test-utils/llm-mock";
import { expect, it, vi } from "vitest";
import { createInformativeSearchTool } from "../src/informative-search-tool.ts";
import { TavilySearch } from "../src/tavily-search.ts";
import { WebAnalysis } from "../src/web-analysis.ts";
import { WebSearch } from "../src/web-search.ts";
import { withUnusedFallback } from "./support/unused-fallback.ts";

it("searches again for a second native Agent request", async () =>
{
  const fetchRequest = vi.fn<typeof fetch>().mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify({
        results: [{ title: "Source", url: "https://example.org/", content: "RAW_EXCERPT_MARKER" }],
      })),
    )
  );
  const reserve = vi.fn().mockResolvedValue({ month: "2026-11" });
  const search = new WebSearch(
    { reserve, exhaust: vi.fn() },
    new TavilySearch("test-key", fetchRequest),
    1000,
  );
  const analysisStream = vi.fn<LanguageModelV3["doStream"]>().mockImplementation(() =>
    Promise.resolve({
      stream: new ReadableStream<LanguageModelV3StreamPart>({
        start(controller)
        {
          controller.enqueue({
            type: "text-delta",
            id: "1",
            delta: JSON.stringify({ summary: "Useful summary", sourceIndexes: [0] }),
          });
          controller.enqueue({
            type: "finish",
            finishReason: { unified: "stop", raw: "stop" },
            usage: {
              inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 1, text: 1, reasoning: 0 },
            },
          });
          controller.close();
        },
      }),
    })
  );
  const tool = createInformativeSearchTool({
    limits: {
      pageLimits: { timeoutMs: 1000, maxBytes: 1000, maxRedirects: 2 },
      modelTimeoutMs: 1000,
      maxOutputTokens: 100,
    },
    readDrawnPage: null,
    requestContext: new RequestContext(),
    search,
    analysis: new WebAnalysis(
      withUnusedFallback({ model: { doStream: analysisStream }, providerOptions: {} }),
    ),
  });
  const model = createMockModel({ version: "v2", mockText: "Answer" });
  if (model.specificationVersion !== "v2") throw new Error("Expected v2 model");
  type NativeStream = Awaited<ReturnType<typeof model.doStream>>["stream"];
  type NativeChunk = NativeStream extends ReadableStream<infer Part> ? Part : never;
  const original = model.doStream.bind(model);
  let calls = 0;
  model.doStream = (options) =>
  {
    calls++;
    if (calls % 2 === 0) return original(options);
    return Promise.resolve({
      stream: new ReadableStream<NativeChunk>({
        start(controller)
        {
          controller.enqueue({ type: "stream-start", warnings: [] });
          controller.enqueue({
            type: "tool-call",
            toolCallId: `web-${String(calls)}`,
            toolName: tool.id,
            input: JSON.stringify({ query: `question ${String(calls)}`, openPages: false }),
          });
          controller.enqueue({
            type: "finish",
            finishReason: "tool-calls",
            usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
          });
          controller.close();
        },
      }),
    });
  };
  const storage = new InMemoryStore({ id: "web-tool" });
  const agent = new Agent({
    id: "web-agent",
    name: "Web agent",
    instructions: "Search",
    model,
    tools: { informative_search: tool },
    durable: false,
  });
  const host = new Mastra({ agents: { agent }, storage, logger: false });
  try
  {
    await storage.init();
    for (const runId of ["first", "second"])
    {
      const execution = await agent.stream("Search", {
        runId,
        maxSteps: 2,
        modelSettings: { maxRetries: 0 },
      });
      const output = await execution.getFullOutput();
      expect(JSON.stringify(output.toolResults)).toContain("Useful summary");
      expect(JSON.stringify(output)).not.toContain("RAW_EXCERPT_MARKER");
    }
    expect(fetchRequest).toHaveBeenCalledTimes(2);
    expect(reserve).toHaveBeenCalledTimes(2);
    expect(analysisStream).toHaveBeenCalledTimes(2);
  }
  finally
  {
    await host.shutdown();
    await storage.close();
  }
});

it("passes a simulated homonym clarification through the native Agent tool", async () =>
{
  const fetchRequest = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
    results: [
      { title: "Doctor", url: "https://example.org/doctor", content: "João Silva is a doctor" },
      { title: "Musician", url: "https://example.org/musician", content: "João Silva is a musician" },
    ],
  }));
  const search = new WebSearch(
    { reserve: vi.fn().mockResolvedValue({ month: "2026-11" }), exhaust: vi.fn() },
    new TavilySearch("test-key", fetchRequest),
    1000,
  );
  const analysisStream = vi.fn<LanguageModelV3["doStream"]>().mockResolvedValue({
    stream: new ReadableStream<LanguageModelV3StreamPart>({
      start(controller)
      {
        controller.enqueue({
          type: "text-delta",
          id: "1",
          delta: JSON.stringify({
            summary: "Há mais de um João Silva. Qual é a profissão dele?",
            sourceIndexes: [0, 1],
          }),
        });
        controller.enqueue({
          type: "finish",
          finishReason: { unified: "stop", raw: "stop" },
          usage: {
            inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
            outputTokens: { total: 1, text: 1, reasoning: 0 },
          },
        });
        controller.close();
      },
    }),
  });
  const tool = createInformativeSearchTool({
    limits: {
      pageLimits: { timeoutMs: 1000, maxBytes: 1000, maxRedirects: 2 },
      modelTimeoutMs: 1000,
      maxOutputTokens: 100,
    },
    readDrawnPage: null,
    requestContext: new RequestContext(),
    search,
    analysis: new WebAnalysis(
      withUnusedFallback({ model: { doStream: analysisStream }, providerOptions: {} }),
    ),
  });
  const model = createMockModel({ version: "v2", mockText: "Qual é a profissão dele?" });
  if (model.specificationVersion !== "v2") throw new Error("Expected v2 model");
  type NativeStream = Awaited<ReturnType<typeof model.doStream>>["stream"];
  type NativeChunk = NativeStream extends ReadableStream<infer Part> ? Part : never;
  const original = model.doStream.bind(model);
  let calls = 0;
  let observedClarification = false;
  model.doStream = async (options) =>
  {
    if (calls++ > 0)
    {
      observedClarification = JSON.stringify(options.prompt).includes("Qual é a profissão dele?");
      return original(options);
    }
    return {
      stream: new ReadableStream<NativeChunk>({
        start(controller)
        {
          controller.enqueue({ type: "stream-start", warnings: [] });
          controller.enqueue({
            type: "tool-call",
            toolCallId: "homonym",
            toolName: tool.id,
            input: JSON.stringify({ query: "João Silva", openPages: false }),
          });
          controller.enqueue({
            type: "finish",
            finishReason: "tool-calls",
            usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
          });
          controller.close();
        },
      }),
    };
  };
  const storage = new InMemoryStore({ id: "web-homonym" });
  const agent = new Agent({
    id: "web-homonym",
    name: "Web agent",
    instructions: "Search",
    model,
    tools: { informative_search: tool },
    durable: false,
  });
  const host = new Mastra({ agents: { agent }, storage, logger: false });
  try
  {
    await storage.init();
    const execution = await agent.stream("Pesquise João Silva", {
      runId: "homonym",
      maxSteps: 2,
      modelSettings: { maxRetries: 0 },
    });
    const output = await execution.getFullOutput();
    expect(observedClarification).toBe(true);
    expect(JSON.stringify(output)).toContain("Qual é a profissão dele?");
    const analysisPrompt = JSON.stringify(analysisStream.mock.calls[0]?.[0].prompt);
    expect(analysisPrompt).toContain("João Silva is a doctor");
    expect(analysisPrompt).toContain("João Silva is a musician");
    expect(fetchRequest).toHaveBeenCalledOnce();
  }
  finally
  {
    await host.shutdown();
    await storage.close();
  }
});
