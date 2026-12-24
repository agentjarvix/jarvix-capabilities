import { SpanType, type TracingContext } from "@mastra/core/observability";

/** Times one step as a child span of the current span, so the steps of one path are measured apart. */
export async function timedStep<T>(
  tracing: TracingContext | undefined,
  name: string,
  step: () => Promise<T>,
): Promise<T>
{
  const span = tracing?.currentSpan?.createChildSpan({ type: SpanType.GENERIC, name });
  try
  {
    const value = await step();
    span?.end();
    return value;
  }
  catch (error)
  {
    span?.error({ error: error instanceof Error ? error : new Error(String(error)), endSpan: true });
    throw error;
  }
}
