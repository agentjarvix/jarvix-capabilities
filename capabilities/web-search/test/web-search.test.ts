import type { ReadDrawnPage } from "@agentjarvix/sdk/capability";
import { RequestContext } from "@mastra/core/request-context";
import { noopObserve } from "@mastra/core/tools";
import { beforeEach, expect, it, vi } from "vitest";
import { createInformativeSearchTool } from "../src/informative-search-tool.ts";
import type { readPublicPage } from "../src/public-page-reader.ts";
import { TavilySearch } from "../src/tavily-search.ts";
import { WebSearch, WebSearchQuotaExhausted } from "../src/web-search.ts";
import { ControlledTavilyQuota } from "./support/controlled-tavily-quota.ts";

let quota: ControlledTavilyQuota;

beforeEach(() =>
{
  quota = new ControlledTavilyQuota();
});

it("reserves before each attempt and stops at the cap without network", async () =>
{
  const fetchRequest = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ results: [] }));
  const connector = new WebSearch(quota, new TavilySearch("key", fetchRequest), 1);
  await expect(connector.search("query", 1000)).resolves.toEqual([]);
  await expect(connector.search("query", 1000)).rejects.toThrow(
    "The web search quota is exhausted until the next month. Do not search the web again; continue by other means.",
  );
  expect(fetchRequest).toHaveBeenCalledOnce();
});

it("blocks the reservation month after provider credit refusal", async () =>
{
  const fetchRequest = vi.fn<typeof fetch>().mockResolvedValue(
    new Response("private response", { status: 432 }),
  );
  const connector = new WebSearch(quota, new TavilySearch("key", fetchRequest), 10);
  await expect(connector.search("query", 1000)).rejects.toBeInstanceOf(WebSearchQuotaExhausted);
  await expect(connector.search("query", 1000)).rejects.toBeInstanceOf(WebSearchQuotaExhausted);
  expect(fetchRequest).toHaveBeenCalledOnce();
});

it("preserves sources and the excerpt when opening a selected result fails", async () =>
{
  const fetchRequest = vi.fn<typeof fetch>().mockResolvedValue(
    Response.json({ results: [{ title: "Title", url: "https://example.org/", content: "excerpt" }] }),
  );
  const page = vi.fn().mockResolvedValue({ text: "excerpt", failure: "BLOCKED" });
  const connector = new WebSearch(
    quota,
    new TavilySearch("key", fetchRequest),
    10,
    page,
  );
  const sources = await connector.search("query", 1000);
  expect(sources).toEqual([{ title: "Title", url: "https://example.org/", content: "excerpt" }]);
  const source = sources[0];
  if (source === undefined) throw new Error("Missing source");
  await expect(connector.open(source, { timeoutMs: 1000, maxBytes: 100, maxRedirects: 1 })).resolves.toEqual({
    text: "excerpt",
    failure: "BLOCKED",
  });
});

it("keeps the reservation after an uncertain network failure", async () =>
{
  const fetchRequest = vi.fn<typeof fetch>().mockRejectedValue(new Error("timeout"));
  const connector = new WebSearch(quota, new TavilySearch("key", fetchRequest), 1);
  await expect(connector.search("query", 1000)).rejects.toMatchObject({ code: "NETWORK_ERROR" });
  await expect(connector.search("query", 1000)).rejects.toBeInstanceOf(WebSearchQuotaExhausted);
  expect(fetchRequest).toHaveBeenCalledOnce();
});

it("never opens a source that was not returned by this connector", async () =>
{
  const page = vi.fn<typeof readPublicPage>();
  const connector = new WebSearch(quota, new TavilySearch("key"), 10, page);
  await expect(
    connector.open(
      { title: "fake", url: "https://example.org", content: "x" },
      { timeoutMs: 1000, maxBytes: 100, maxRedirects: 1 },
    ),
  ).rejects.toThrow(/not returned/u);
  expect(page).not.toHaveBeenCalled();
});

it("does not treat rate limiting as a credit refusal", async () =>
{
  const fetchRequest = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(Response.json({ results: [] }));
  const connector = new WebSearch(quota, new TavilySearch("key", fetchRequest), 2);
  await expect(connector.search("query", 1000)).rejects.toMatchObject({ code: "HTTP_ERROR", status: 429 });
  await expect(connector.search("query", 1000)).resolves.toEqual([]);
  expect(fetchRequest).toHaveBeenCalledTimes(2);
});

it("shares the persisted quota across two native tool bindings", async () =>
{
  const fetchRequest = vi.fn<typeof fetch>().mockImplementation(() =>
    Promise.resolve(Response.json({
      results: [{ title: "Source", url: "https://example.org/", content: "raw excerpt" }],
    }))
  );
  const analysis = {
    analyze: vi.fn().mockResolvedValue({ summary: "Useful summary", sourceUrls: ["https://example.org/"] }),
  };
  const binding = {
    limits: {
      pageLimits: { timeoutMs: 1000, maxBytes: 1000, maxRedirects: 2 },
      modelTimeoutMs: 1000,
      maxOutputTokens: 100,
    },
    readDrawnPage: null,
    requestContext: new RequestContext(),
    search: new WebSearch(quota, new TavilySearch("key", fetchRequest), 2),
    analysis,
  };
  const first = createInformativeSearchTool(binding);
  const second = createInformativeSearchTool(binding);
  if (first.execute === undefined || second.execute === undefined) throw new Error("Tool unavailable");
  const options = { requestContext: new RequestContext(), observe: noopObserve };
  const firstResult = await first.execute({ query: "first", openPages: false }, options);
  const secondResult = await second.execute({ query: "second", openPages: false }, options);
  expect(JSON.stringify([firstResult, secondResult])).toContain("Useful summary");
  expect(fetchRequest).toHaveBeenCalledTimes(2);
  expect(quota.reservations).toBe(2);
  await expect(first.execute({ query: "third", openPages: false }, options))
    .rejects.toBeInstanceOf(WebSearchQuotaExhausted);
  expect(fetchRequest).toHaveBeenCalledTimes(2);
});

it("analyzes the page as a browser drew it when it came almost empty, for the run that asks", async () =>
{
  const fetchRequest = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
    results: [
      { title: "Drawn", url: "https://example.org/drawn", content: "first excerpt" },
      { title: "Blocked", url: "https://example.org/blocked", content: "second excerpt" },
    ],
  }));
  const readPage = vi.fn<typeof readPublicPage>((source) =>
    Promise.resolve(
      source.title === "Drawn"
        ? { text: "Menu", failure: null }
        : { text: source.content, failure: "HTTP_ERROR" },
    )
  );
  const readDrawnPage = vi.fn<ReadDrawnPage>().mockResolvedValue({
    status: "DRAWN",
    text: "Open from 8 to 18",
  });
  const analyze = vi.fn().mockResolvedValue({ summary: "From 8 to 18", sourceUrls: [] });
  const requestContext = new RequestContext();
  const tool = createInformativeSearchTool({
    limits: {
      pageLimits: { timeoutMs: 1000, maxBytes: 1000, maxRedirects: 2 },
      modelTimeoutMs: 1000,
      maxOutputTokens: 100,
    },
    readDrawnPage,
    requestContext,
    search: new WebSearch(quota, new TavilySearch("key", fetchRequest), 1, readPage),
    analysis: { analyze },
  });
  if (tool.execute === undefined) throw new Error("Tool unavailable");
  const { signal } = new AbortController();
  await tool.execute(
    { query: "opening hours", openPages: true },
    { requestContext: new RequestContext(), observe: noopObserve, abortSignal: signal },
  );
  expect(readDrawnPage).toHaveBeenCalledOnce();
  const [page, askedFor, askedSignal] = readDrawnPage.mock.calls[0] ?? [];
  expect(page).toEqual({ address: "https://example.org/drawn", charactersBefore: 4 });
  expect(askedFor).toBe(requestContext);
  expect(askedSignal).toBe(signal);
  expect(analyze.mock.calls[0]?.[1]).toEqual([
    { url: "https://example.org/drawn", excerpt: "first excerpt", pageText: "Open from 8 to 18" },
    { url: "https://example.org/blocked", excerpt: "second excerpt", pageText: null },
  ]);
});
