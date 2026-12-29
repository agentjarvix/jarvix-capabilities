import type { LanguageModelV3, LanguageModelV3StreamPart } from "@ai-sdk/provider";
import { expect, it, vi } from "vitest";
import { WebAnalysis } from "../src/web-analysis.ts";
import { withUnusedFallback } from "./support/unused-fallback.ts";

function modelOutput(output: string)
{
  return {
    stream: new ReadableStream<LanguageModelV3StreamPart>({
      start(controller)
      {
        controller.enqueue({ type: "text-delta", id: "1", delta: output });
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
  };
}

it("uses a transient prompt, disables storage, and resolves source references", async () =>
{
  const doStream = vi.fn<LanguageModelV3["doStream"]>().mockResolvedValue(
    modelOutput(JSON.stringify({ summary: "Useful summary", sourceIndexes: [1] })),
  );
  const analysis = new WebAnalysis(withUnusedFallback({
    model: { doStream },
    providerOptions: { openai: { store: false, reasoningEffort: "xhigh" } },
  }));
  const result = await analysis.analyze(
    "question",
    [
      { url: "https://example.org/one", excerpt: "EXCERPT_MARKER", pageText: null },
      { url: "https://example.org/two", excerpt: "other", pageText: "PAGE_MARKER" },
    ],
    100,
    1000,
  );
  expect(result).toEqual({
    summary: "Useful summary",
    sourceUrls: ["https://example.org/two"],
  });
  const options = doStream.mock.calls[0]?.[0];
  expect(JSON.stringify(options?.prompt)).toContain("EXCERPT_MARKER");
  expect(JSON.stringify(options?.prompt)).toContain("PAGE_MARKER");
  expect(options?.providerOptions?.["openai"]).toMatchObject({ store: false });
  expect(options?.responseFormat?.type).toBe("json");
  expect(JSON.stringify(result)).not.toContain("EXCERPT_MARKER");
  expect(JSON.stringify(result)).not.toContain("PAGE_MARKER");
});

it("instructs the model to clarify homonyms and returns its simulated question", async () =>
{
  const doStream = vi.fn<LanguageModelV3["doStream"]>().mockResolvedValue(
    modelOutput(
      JSON.stringify({
        summary: "Há mais de um João Silva. Qual é a profissão dele?",
        sourceIndexes: [0, 1],
      }),
    ),
  );
  const analysis = new WebAnalysis(withUnusedFallback({ model: { doStream }, providerOptions: {} }));
  const result = await analysis.analyze(
    "Pesquise João Silva",
    [
      { url: "https://example.org/doctor", excerpt: "João Silva is a doctor", pageText: null },
      { url: "https://example.org/musician", excerpt: "João Silva is a musician", pageText: null },
    ],
    100,
    1000,
  );
  const prompt = doStream.mock.calls[0]?.[0].prompt;
  expect(JSON.stringify(prompt)).toContain("João Silva is a doctor");
  expect(JSON.stringify(prompt)).toContain("João Silva is a musician");
  expect(JSON.stringify(prompt)).toMatch(/ask.*identifying detail/iu);
  expect(result.summary).toContain("?");
  expect(result.sourceUrls).toEqual(["https://example.org/doctor", "https://example.org/musician"]);
});

it("instructs the model to state only what the sources say, and to say when they do not answer", async () =>
{
  const summary = "The page does not say what to give.";
  const doStream = vi.fn<LanguageModelV3["doStream"]>().mockResolvedValue(
    modelOutput(JSON.stringify({ summary, sourceIndexes: [0] })),
  );
  const analysis = new WebAnalysis(withUnusedFallback({ model: { doStream }, providerOptions: {} }));
  const sources = [{ url: "https://example.org/gifts", excerpt: "Gift ideas", pageText: null }];
  expect(await analysis.analyze("What should I give?", sources, 100, 1000))
    .toEqual({ summary, sourceUrls: ["https://example.org/gifts"] });
  const instructions = doStream.mock.calls[0]?.[0].prompt[0]?.content;
  expect(instructions).toContain("State only what the sources say.");
  // The output needs at least one index, so a page without the answer still counts as read.
  expect(instructions).toContain(
    "If they say little or do not answer the question, say so in the summary and give the indexes of the sources you read.",
  );
  expect(instructions).toContain(
    "Never add examples, names, prices or suggestions that are not in them.",
  );
});

it("rejects a hallucinated source index without exposing content in errors", async () =>
{
  const doStream = vi.fn<LanguageModelV3["doStream"]>().mockResolvedValue(
    modelOutput(JSON.stringify({ summary: "secret-marker", sourceIndexes: [4] })),
  );
  const analysis = new WebAnalysis(withUnusedFallback({
    model: { doStream },
    providerOptions: { openai: { store: false, reasoningEffort: "xhigh" } },
  }));
  const error: unknown = await analysis.analyze(
    "question",
    [{ url: "https://example.org/", excerpt: "secret-marker", pageText: null }],
    100,
    1000,
  ).catch((failure: unknown) => failure);
  expect(String(error)).not.toContain("secret-marker");
  expect(error).toBeInstanceOf(Error);
});

it("sanitizes provider errors", async () =>
{
  const doStream = vi.fn<LanguageModelV3["doStream"]>().mockRejectedValue(new Error("private excerpt"));
  const analysis = new WebAnalysis(withUnusedFallback({
    model: { doStream },
    providerOptions: { openai: { store: false, reasoningEffort: "xhigh" } },
  }));
  const error: unknown = await analysis.analyze(
    "question",
    [{ url: "https://example.org/", excerpt: "private excerpt", pageText: null }],
    100,
    1000,
  ).catch((failure: unknown) => failure);
  expect(String(error)).not.toContain("private excerpt");
  expect(error).toBeInstanceOf(Error);
});

it("allows an analysis matching source text for transient use", async () =>
{
  const doStream = vi.fn<LanguageModelV3["doStream"]>().mockResolvedValue(
    modelOutput(JSON.stringify({ summary: "SOURCE_TEXT", sourceIndexes: [0] })),
  );
  const analysis = new WebAnalysis(withUnusedFallback({ model: { doStream }, providerOptions: {} }));
  await expect(analysis.analyze(
    "question",
    [{
      url: "https://example.org/",
      excerpt: "SOURCE_TEXT",
      pageText: null,
    }],
    100,
    1000,
  )).resolves.toEqual({ summary: "SOURCE_TEXT", sourceUrls: ["https://example.org/"] });
});

it("rejects incomplete and invalid structured output without returning raw content", async () =>
{
  const doStream = vi.fn<LanguageModelV3["doStream"]>().mockResolvedValue(modelOutput("raw-secret"));
  const analysis = new WebAnalysis(withUnusedFallback({
    model: { doStream },
    providerOptions: { openai: { store: false, reasoningEffort: "xhigh" } },
  }));
  const error: unknown = await analysis.analyze(
    "question",
    [{ url: "https://example.org/", excerpt: "raw-secret", pageText: null }],
    100,
    1000,
  ).catch((failure: unknown) => failure);
  expect(String(error)).toBe("Error: Web analysis unavailable");
});

it("cancels a stalled model stream on deadline", async () =>
{
  vi.useFakeTimers();
  const cancelled = vi.fn();
  const doStream = vi.fn<LanguageModelV3["doStream"]>().mockResolvedValue({
    stream: new ReadableStream<LanguageModelV3StreamPart>({ cancel: cancelled }),
  });
  const analysis = new WebAnalysis(withUnusedFallback({
    model: { doStream },
    providerOptions: { openai: { store: false, reasoningEffort: "xhigh" } },
  }));
  const pending = analysis.analyze(
    "question",
    [{ url: "https://example.org/", excerpt: "secret", pageText: null }],
    100,
    50,
  );
  const failed = expect(pending).rejects.toThrow("Web analysis unavailable");
  await vi.advanceTimersByTimeAsync(51);
  await failed;
  expect(cancelled).toHaveBeenCalledOnce();
  vi.useRealTimers();
});

it("repeats a failed primary call once on the fallback with the fallback's own options", async () =>
{
  const primary = vi.fn<LanguageModelV3["doStream"]>().mockRejectedValue(new Error("Anthropic overloaded"));
  const fallback = vi.fn<LanguageModelV3["doStream"]>().mockResolvedValue(
    modelOutput(JSON.stringify({ summary: "Fallback summary", sourceIndexes: [0] })),
  );
  const analysis = new WebAnalysis([
    { model: { doStream: primary }, providerOptions: { anthropic: { effort: "xhigh" } } },
    {
      model: { doStream: fallback },
      providerOptions: { openai: { store: false, reasoningEffort: "xhigh" } },
    },
  ]);
  const source = { url: "https://example.org/", excerpt: "excerpt", pageText: null };
  await expect(analysis.analyze("question", [source], 100, 1000)).resolves.toMatchObject({
    summary: "Fallback summary",
  });
  expect(primary).toHaveBeenCalledOnce();
  expect(fallback).toHaveBeenCalledOnce();
  expect(fallback.mock.calls[0]?.[0].providerOptions).toEqual({
    openai: { store: false, reasoningEffort: "xhigh" },
  });
  // One hop: a failed fallback fails the call without returning to the primary.
  fallback.mockRejectedValue(new Error("Codex unavailable"));
  await expect(analysis.analyze("question", [source], 100, 1000)).rejects.toThrow("Web analysis unavailable");
  expect(primary).toHaveBeenCalledTimes(2);
  expect(fallback).toHaveBeenCalledTimes(2);
});

it("does not move to the fallback once the call has timed out", async () =>
{
  const primary = vi.fn<LanguageModelV3["doStream"]>().mockImplementation(({ abortSignal }) =>
    new Promise((_resolve, reject) =>
    {
      abortSignal?.addEventListener("abort", () => reject(new Error("aborted")));
    })
  );
  const fallback = vi.fn<LanguageModelV3["doStream"]>();
  const analysis = new WebAnalysis([
    { model: { doStream: primary }, providerOptions: {} },
    { model: { doStream: fallback }, providerOptions: {} },
  ]);
  await expect(
    analysis.analyze(
      "question",
      [{ url: "https://example.org/", excerpt: "excerpt", pageText: null }],
      100,
      20,
    ),
  ).rejects.toThrow("Web analysis unavailable");
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(fallback).not.toHaveBeenCalled();
});
