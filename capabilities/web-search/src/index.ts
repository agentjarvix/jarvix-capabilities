import { defineCapability } from "@agentjarvix/sdk/capability";
import { z } from "zod";
import { createInformativeSearchTool } from "./informative-search-tool.ts";
import { TavilySearch } from "./tavily-search.ts";
import { WebAnalysis } from "./web-analysis.ts";
import { WebSearch } from "./web-search.ts";

const EnvironmentSchema = z.object({
  TAVILY_API_KEY: z.string().trim().min(1),
  TAVILY_MONTHLY_CAP: z.coerce.number().int().min(1).max(1000).default(1000),
  /** The time that the search, each page and the analysis have, one by one. */
  TIMEOUT_MS: z.coerce.number().int().positive().max(2147483647).default(120000),
});

export default defineCapability((host) =>
{
  const environment = EnvironmentSchema.parse(host.environment);
  const search = new WebSearch(
    host.tavilyQuota,
    new TavilySearch(environment.TAVILY_API_KEY),
    environment.TAVILY_MONTHLY_CAP,
  );
  return {
    tools: (run) =>
      run.kind === "COMPOSITION" ? {} : {
        informative_search: createInformativeSearchTool({
          limits: {
            pageLimits: { timeoutMs: environment.TIMEOUT_MS, maxBytes: 1048576, maxRedirects: 3 },
            modelTimeoutMs: environment.TIMEOUT_MS,
            maxOutputTokens: 8000,
          },
          readDrawnPage: host.readDrawnPage ?? null,
          requestContext: run.requestContext,
          search,
          analysis: {
            analyze: async (...question) =>
              new WebAnalysis(await host.models("web-analysis", run.requestContext)).analyze(...question),
          },
        }),
      },
  };
});
