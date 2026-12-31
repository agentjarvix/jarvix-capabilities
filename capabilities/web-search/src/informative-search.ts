import type { TracingContext } from "@mastra/core/observability";
import { drawnWhenSparse, type DrawPage } from "./drawn-page.ts";
import type { PageFailure, PageLimits } from "./public-page-reader.ts";
import { timedStep } from "./timed-step.ts";
import type { WebAnalysis, WebAnalysisResult, WebAnalysisSource } from "./web-analysis.ts";
import type { WebSearch } from "./web-search.ts";

export interface InformativeSearchRequest
{
  readonly query: string;
  readonly openPages: boolean;
  readonly pageLimits: PageLimits;
  /** Null when the server has no browser: a page is then only read the simple way. */
  readonly drawPage: DrawPage | null;
  readonly modelTimeoutMs: number;
  readonly maxOutputTokens: number;
}
export interface InformativePageFailure
{
  readonly url: string;
  readonly reason: PageFailure;
}
export interface InformativeSearchOutcome
{
  readonly result: WebAnalysisResult | null;
  readonly pageFailures: readonly InformativePageFailure[];
}

/** The analysis is transient; callers must not retain it in native history or checkpoints. */
export async function informativeSearch(
  request: InformativeSearchRequest,
  search: Pick<WebSearch, "search" | "open">,
  analysis: Pick<WebAnalysis, "analyze">,
  tracing?: TracingContext,
): Promise<InformativeSearchOutcome>
{
  const results = await timedStep(
    tracing,
    "jarvix-informative-search",
    () => search.search(request.query, request.modelTimeoutMs),
  );
  if (results.length === 0) return { result: null, pageFailures: [] };
  // Pages open together: the slowest page, not their sum, bounds the wait.
  const pages = request.openPages
    ? await timedStep(
      tracing,
      "jarvix-informative-pages",
      () =>
        Promise.all(results.map(async (result) =>
        {
          const page = await search.open(result, request.pageLimits);
          return request.drawPage === null ? page : drawnWhenSparse(page, result.url, request.drawPage);
        })),
    )
    : results.map(() => null);
  const sources: WebAnalysisSource[] = [];
  const pageFailures: InformativePageFailure[] = [];
  for (const [index, result] of results.entries())
  {
    const page = pages[index] ?? null;
    if (page !== null && page.failure !== null) pageFailures.push({ url: result.url, reason: page.failure });
    sources.push({
      url: result.url,
      excerpt: result.content,
      pageText: page?.failure === null ? page.text : null,
    });
  }
  const result = await timedStep(
    tracing,
    "jarvix-informative-analyze",
    () => analysis.analyze(request.query, sources, request.maxOutputTokens, request.modelTimeoutMs),
  );
  return { result, pageFailures };
}
