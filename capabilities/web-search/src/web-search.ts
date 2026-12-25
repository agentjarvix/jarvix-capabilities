import type { TavilyQuota } from "@agentjarvix/sdk/capability";
import { type PageLimits, type PageReadResult, readPublicPage } from "./public-page-reader.ts";
import { type TavilySearch, TavilySearchError, type TavilySearchResult } from "./tavily-search.ts";

/** What the model reads when the month's searches are over. */
export class WebSearchQuotaExhausted extends Error
{
  constructor()
  {
    super(
      "The web search quota is exhausted until the next month. Do not search the web again; continue by other means.",
    );
    this.name = "WebSearchQuotaExhausted";
  }
}

/** Results and page contents are transient and must not be checkpointed or logged. */
export class WebSearch
{
  private readonly observedSources = new WeakSet<TavilySearchResult>();

  constructor(
    private readonly quota: TavilyQuota,
    private readonly tavily: Pick<TavilySearch, "search">,
    private readonly cap: number,
    private readonly readPage: typeof readPublicPage = readPublicPage,
  )
  {}

  async search(query: string, timeoutMs: number): Promise<readonly TavilySearchResult[]>
  {
    const reservation = await this.quota.reserve(this.cap);
    if (reservation === null) throw new WebSearchQuotaExhausted();
    try
    {
      const results = await this.tavily.search(query, timeoutMs);
      for (const result of results) this.observedSources.add(result);
      return results;
    }
    catch (error)
    {
      if (error instanceof TavilySearchError && error.code === "HTTP_ERROR" && error.status === 432)
      {
        await this.quota.exhaust(reservation);
        throw new WebSearchQuotaExhausted();
      }
      throw error;
    }
  }

  async open(source: TavilySearchResult, limits: PageLimits): Promise<PageReadResult>
  {
    if (!this.observedSources.has(source)) throw new Error("Page was not returned by this search");
    return this.readPage(source, limits);
  }
}
