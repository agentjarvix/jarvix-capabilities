import type { ReadDrawnPage } from "@agentjarvix/sdk/capability";
import type { LanguageModelV2ToolResultOutput } from "@ai-sdk/provider";
import type { RequestContext } from "@mastra/core/request-context";
import { createTool, isValidationError } from "@mastra/core/tools";
import { z } from "zod";
import { informativeSearch, type InformativeSearchRequest } from "./informative-search.ts";

export interface InformativeSearchToolBinding
{
  readonly limits: Pick<InformativeSearchRequest, "pageLimits" | "modelTimeoutMs" | "maxOutputTokens">;
  readonly readDrawnPage: ReadDrawnPage | null;
  /** The run's own, by which the server knows for whom a page is drawn. */
  readonly requestContext: RequestContext;
  readonly search: Parameters<typeof informativeSearch>[1];
  readonly analysis: Parameters<typeof informativeSearch>[2];
}

const InputSchema = z.strictObject({
  query: z.string().trim().min(1),
  openPages: z.boolean(),
});
const OutputSchema = z.strictObject({
  result: z.strictObject({ summary: z.string(), sourceUrls: z.array(z.string()).readonly() }).nullable(),
  pageFailures: z.array(z.strictObject({
    url: z.string(),
    reason: z.enum([
      "BLOCKED",
      "NETWORK_ERROR",
      "TIMEOUT",
      "UNSUPPORTED",
      "TOO_LARGE",
      "REDIRECT_LIMIT",
      "HTTP_ERROR",
    ]),
  })).readonly(),
});

/** Search material is analyzed directly; only the structured synthesis enters tool history. */
export function createInformativeSearchTool(binding: InformativeSearchToolBinding)
{
  return createTool({
    id: "informative_search",
    description: "Search the web for information. Open pages when needed.",
    inputSchema: InputSchema,
    outputSchema: OutputSchema,
    toModelOutput: (result): LanguageModelV2ToolResultOutput =>
    {
      if (isValidationError(result)) return { type: "error-json", value: z.json().parse(result) };
      return { type: "text", value: JSON.stringify(OutputSchema.parse(result)) };
    },
    async execute(input, context)
    {
      const { abortSignal } = context;
      abortSignal?.throwIfAborted();
      const { readDrawnPage, requestContext } = binding;
      const outcome = await informativeSearch(
        {
          query: input.query,
          openPages: input.openPages,
          ...binding.limits,
          drawPage: readDrawnPage === null
            ? null
            : (page) => readDrawnPage(page, requestContext, abortSignal),
        },
        binding.search,
        binding.analysis,
        context.tracingContext,
      );
      abortSignal?.throwIfAborted();
      return outcome;
    },
  });
}
