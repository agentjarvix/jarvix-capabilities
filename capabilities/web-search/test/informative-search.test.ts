import type { LanguageModelV3, LanguageModelV3StreamPart } from "@ai-sdk/provider";
import type { TracingContext } from "@mastra/core/observability";
import { expect, it, vi } from "vitest";
import { z } from "zod";
import { informativeSearch } from "../src/informative-search.ts";
import type { PageReadResult } from "../src/public-page-reader.ts";
import { TavilySearch } from "../src/tavily-search.ts";
import { WebAnalysis } from "../src/web-analysis.ts";
import { WebSearch } from "../src/web-search.ts";
import { withUnusedFallback } from "./support/unused-fallback.ts";

it("performs a fresh search and transient analysis for each question", async () =>
{
  const fetchRequest = vi.fn<typeof fetch>().mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify({
        results: [{ title: "Source", url: "https://example.org/", content: "EXCERPT_MARKER" }],
      })),
    )
  );
  const reserve = vi.fn().mockResolvedValue({ month: "2026-11" });
  const readPage = vi.fn().mockResolvedValue({ text: "PAGE_MARKER", failure: null });
  const search = new WebSearch(
    { reserve, exhaust: vi.fn() },
    new TavilySearch("test-key", fetchRequest),
    1000,
    readPage,
  );
  const doStream = vi.fn<LanguageModelV3["doStream"]>().mockImplementation(() =>
    Promise.resolve({
      stream: new ReadableStream<LanguageModelV3StreamPart>({
        start(controller)
        {
          controller.enqueue({
            type: "text-delta",
            id: "1",
            delta: JSON.stringify({ summary: "Answer", sourceIndexes: [0] }),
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
  const analysis = new WebAnalysis(withUnusedFallback({ model: { doStream }, providerOptions: {} }));
  const request = {
    openPages: true,
    drawPage: null,
    pageLimits: { timeoutMs: 1000, maxBytes: 1000, maxRedirects: 2 },
    modelTimeoutMs: 1000,
    maxOutputTokens: 100,
  };
  const first = await informativeSearch({ ...request, query: "first question" }, search, analysis);
  const second = await informativeSearch({ ...request, query: "second question" }, search, analysis);
  expect(first.result).toEqual({ summary: "Answer", sourceUrls: ["https://example.org/"] });
  expect(second.result).toEqual(first.result);
  expect(fetchRequest).toHaveBeenCalledTimes(2);
  expect(reserve).toHaveBeenCalledTimes(2);
  expect(doStream).toHaveBeenCalledTimes(2);
  expect(readPage).toHaveBeenCalledTimes(2);
});

/** The part of a child span's options this test reads. */
interface SpanOptions
{
  readonly name: string;
}

it("opens every page at once and times the search, the pages and the analysis apart", async () =>
{
  const results = [
    { title: "First", url: "https://example.org/first", content: "FIRST" },
    { title: "Second", url: "https://example.org/second", content: "SECOND" },
  ];
  const opened: string[] = [];
  let release: () => void = () => undefined;
  const bothOpen = new Promise<void>((resolve) =>
  {
    release = resolve;
  });
  // Each page answers only once both are being read: reading them one at a time would never finish.
  const open = vi.fn(async (result: (typeof results)[number]): Promise<PageReadResult> =>
  {
    opened.push(result.url);
    if (opened.length === results.length) release();
    await bothOpen;
    return { text: `PAGE ${result.content}`, failure: null };
  });
  const analyze = vi.fn().mockResolvedValue({ summary: "Answer", sourceUrls: [results[1]?.url] });
  const spans: string[] = [];
  const tracing = z.custom<TracingContext>().parse({
    currentSpan: {
      createChildSpan: (options: SpanOptions) =>
      {
        spans.push(options.name);
        return { end: () => undefined, error: () => undefined };
      },
    },
  });
  const outcome = await informativeSearch(
    {
      query: "question",
      openPages: true,
      drawPage: null,
      pageLimits: { timeoutMs: 1000, maxBytes: 1000, maxRedirects: 2 },
      modelTimeoutMs: 1000,
      maxOutputTokens: 100,
    },
    { search: vi.fn().mockResolvedValue(results), open },
    { analyze },
    tracing,
  );
  expect(outcome).toEqual({ result: { summary: "Answer", sourceUrls: [results[1]?.url] }, pageFailures: [] });
  expect(open).toHaveBeenCalledTimes(2);
  // Sources keep the search order whatever order the pages finished in.
  expect(analyze.mock.calls[0]?.[1]).toEqual([
    { url: results[0]?.url, excerpt: "FIRST", pageText: "PAGE FIRST" },
    { url: results[1]?.url, excerpt: "SECOND", pageText: "PAGE SECOND" },
  ]);
  expect(spans).toEqual([
    "jarvix-informative-search",
    "jarvix-informative-pages",
    "jarvix-informative-analyze",
  ]);
});
