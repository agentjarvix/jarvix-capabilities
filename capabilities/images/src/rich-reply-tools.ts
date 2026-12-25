import { renderedImages, RenderedImageSchema, richReplyRendersKey } from "@agentjarvix/sdk/capability";
import type { MastraDBMessage } from "@mastra/core/agent";
import type { RequestContext } from "@mastra/core/request-context";
import { createTool } from "@mastra/core/tools";
import type { Renderer } from "rich-reply";
import { RichReplyInputSchema } from "rich-reply";
import { z } from "zod";

/** What renders a Rich Reply for the conversation's locale. */
export interface RichReplyRendering
{
  forLocale(locale: string): Renderer;
}

/** A stored image, by the id its message refers to. */
export interface StoredImage
{
  readonly mediaId: string;
}

/** What render_image needs: the renderers, the conversation's locale and where the Runtime stores the media it sends. */
export interface RichReplyToolConfiguration
{
  readonly renderers: RichReplyRendering;
  readonly locale: (requestContext: RequestContext) => Promise<string>;
  readonly store: (
    png: Uint8Array,
    contentType: string,
    requestContext: RequestContext,
  ) => Promise<StoredImage>;
}

const RenderImageInputSchema = z.strictObject({ image: RichReplyInputSchema });

/** The model receives the stored image's id, never its bytes. */
const RenderImageOutputSchema = RenderedImageSchema;

/** A render call as the run's assistant message records it. */
const RenderCallPartSchema = z.object({
  type: z.literal("tool-invocation"),
  toolInvocation: z.object({
    toolCallId: z.string(),
    toolName: z.literal("render_image"),
    args: z.unknown(),
  }),
});

/** The model step that made a render call: its key and its render calls with valid input, in the model's order. */
interface RenderStep
{
  readonly key: string;
  readonly calls: readonly string[];
}

/** The step of the run's messages that holds the call; Mastra keeps a run's steps in one message, each after a step-start. */
function renderStep(messages: readonly MastraDBMessage[], toolCallId: string): RenderStep | null
{
  for (const message of messages)
  {
    if (message.role !== "assistant") continue;
    let step = 0;
    let calls: string[] = [];
    let found = false;
    for (const part of message.content.parts)
    {
      if (part.type === "step-start")
      {
        if (found) break;
        step += 1;
        calls = [];
        continue;
      }
      const call = RenderCallPartSchema.safeParse(part);
      // A call whose input is invalid never renders, so it takes no place.
      if (!call.success || !RenderImageInputSchema.safeParse(call.data.toolInvocation.args).success) continue;
      calls.push(call.data.toolInvocation.toolCallId);
      if (call.data.toolInvocation.toolCallId === toolCallId) found = true;
    }
    if (found) return { key: `${message.id}:${String(step)}`, calls };
  }
  return null;
}

/** The highest number each run had given when each of its steps started rendering. */
const stepBases = new WeakMap<RequestContext, Map<string, number>>();

/** Renders a list, table, status card, chart or free layout as an image of this run's reply. */
export function createRichReplyTools(configuration: RichReplyToolConfiguration)
{
  return {
    render_image: createTool({
      id: "render_image",
      description:
        "Render structured content as an image: a list, table, status card, chart or free layout. Use it when the person asks for an image, or when a list, table, status or chart reads better as an image than as text. The image goes with the reply, whose short text carries the main point as its caption. The result is the image's number and stored id; it is never shown to you.",
      inputSchema: RenderImageInputSchema,
      outputSchema: RenderImageOutputSchema,
      async execute({ image }, context)
      {
        context.abortSignal?.throwIfAborted();
        const requestContext = context.requestContext;
        const toolCallId = context.agent?.toolCallId;
        if (toolCallId === undefined || toolCallId.trim() === "")
        {
          throw new Error("An image is rendered only by a model tool call");
        }
        // The model's renders of one step run together and in no fixed order, so each is numbered by its place among the
        // step's calls, after the numbers earlier steps gave; a render that fails leaves its number unused.
        const step = renderStep(context.agent?.getMessages?.() ?? [], toolCallId);
        if (step === null) throw new Error("An image is numbered only by its call in the model's step");
        const bases = stepBases.get(requestContext) ?? new Map<string, number>();
        stepBases.set(requestContext, bases);
        const base = bases.get(step.key)
          ?? Math.max(0, ...renderedImages(requestContext).map((entry) => entry.imageNumber));
        bases.set(step.key, base);
        const imageNumber = base + step.calls.indexOf(toolCallId) + 1;
        const renderer = configuration.renderers.forLocale(await configuration.locale(requestContext));
        const rendered = await renderer.render(image);
        const { mediaId } = await configuration.store(rendered.png, rendered.mimeType, requestContext);
        context.abortSignal?.throwIfAborted();
        // No await between reading and writing, so parallel calls never drop each other's entry.
        const entry = { imageNumber, mediaId };
        requestContext.set(
          richReplyRendersKey,
          [...renderedImages(requestContext), entry].sort((left, right) =>
            left.imageNumber - right.imageNumber
          ),
        );
        return entry;
      },
    }),
  };
}
