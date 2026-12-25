import { renderedImages, resolveRenderedImages } from "@agentjarvix/sdk/capability";
import type { MastraDBMessage } from "@mastra/core/agent";
import { RequestContext } from "@mastra/core/request-context";
import { isValidationError, noopObserve, type ToolExecutionContext } from "@mastra/core/tools";
import { defaultTheme } from "rich-reply";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { RichReplyRenderers } from "../src/rich-reply-renderers.ts";
import { createRichReplyTools, type RichReplyRendering, type StoredImage } from "../src/rich-reply-tools.ts";

const pngSignature = [0x89, 0x50, 0x4e, 0x47];
const checklist = {
  template: "list",
  title: "Pendências de hoje",
  items: [{ text: "Pagar a conta de luz", checked: false }, { text: "Comprar café", checked: true }],
};

const renderers = new RichReplyRenderers();

interface StoredPng
{
  readonly bytes: Uint8Array;
  readonly contentType: string;
}

/** What the Runtime stored, by media id, numbered in the order it was stored. */
class ControlledMediaStore
{
  readonly objects = new Map<string, StoredPng>();
  failure: Error | null = null;

  store(bytes: Uint8Array, contentType: string): Promise<StoredImage>
  {
    if (this.failure !== null) return Promise.reject(this.failure);
    const mediaId = `media-${String(this.objects.size + 1)}`;
    this.objects.set(mediaId, { bytes, contentType });
    return Promise.resolve({ mediaId });
  }
}

let media: ControlledMediaStore;

beforeEach(() =>
{
  media = new ControlledMediaStore();
});

/** The render calls each run's model made so far, each in its own step unless a test gives the steps. */
const runCalls = new WeakMap<RequestContext, string[]>();

/** The run's assistant message as Mastra keeps it: each step after a step-start, its calls in the model's order. */
function assistantMessage(steps: readonly (readonly string[])[]): MastraDBMessage
{
  return z.custom<MastraDBMessage>().parse({
    id: "assistant-message",
    role: "assistant",
    createdAt: new Date("2026-12-01T12:00:00Z"),
    content: {
      format: 2,
      parts: steps.flatMap((calls) => [
        { type: "step-start" },
        ...calls.map((toolCallId) => ({
          type: "tool-invocation",
          toolInvocation: { state: "call", toolCallId, toolName: "render_image", args: { image: checklist } },
        })),
      ]),
    },
  });
}

function tool(rendering: RichReplyRendering = renderers, steps?: readonly (readonly string[])[])
{
  const tools = createRichReplyTools({
    renderers: rendering,
    locale: () => Promise.resolve("pt-BR"),
    store: (png, contentType) => media.store(png, contentType),
  });
  const render = tools.render_image;
  if (render.execute === undefined) throw new Error("render_image has no execute");
  const execute = render.execute;
  return (input: unknown, requestContext: RequestContext, toolCallId: string) =>
  {
    const called = runCalls.get(requestContext) ?? [];
    runCalls.set(requestContext, called.includes(toolCallId) ? called : [...called, toolCallId]);
    const modelSteps = steps ?? (runCalls.get(requestContext) ?? []).map((call) => [call]);
    return execute(
      z.custom<Parameters<typeof execute>[0]>().parse(input),
      z.custom<ToolExecutionContext>().parse({
        requestContext,
        observe: noopObserve,
        agent: {
          toolCallId,
          messages: [],
          getMessages: () => [assistantMessage(modelSteps)],
          suspend: () => Promise.resolve(),
        },
      }),
    );
  };
}

describe("render_image", () =>
{
  it("stores one PNG and gives the model only its number and id", async () =>
  {
    const requestContext = new RequestContext();
    const result = await tool()({ image: checklist }, requestContext, "call-1");
    expect(result).toEqual({ imageNumber: 1, mediaId: "media-1" });
    const stored = media.objects.get("media-1");
    expect([...(stored?.bytes.slice(0, 4) ?? [])]).toEqual(pngSignature);
    expect(stored?.contentType).toBe("image/png");
    const second = await tool()({ image: { ...checklist, title: "Amanhã" } }, requestContext, "call-2");
    expect(second).toMatchObject({ imageNumber: 2 });
    expect(renderedImages(requestContext).map((image) => image.imageNumber)).toEqual([1, 2]);
  });

  it("numbers a step's renders in the order the model called them, whichever starts or is stored first", async () =>
  {
    // The model's two renders of one step run together and start in no fixed order: here its second call starts
    // first, and its first call finishes only once the second is stored.
    const brand = renderers.forLocale("pt-BR");
    let finishFirst = (): void => undefined;
    const firstMayFinish = new Promise<undefined>((resolve) =>
    {
      finishFirst = () => resolve(undefined);
    });
    const rendering: RichReplyRendering = {
      forLocale: () => ({
        ...brand,
        render: async (input) =>
        {
          if (input.template === "list" && input.title === "Primeira") await firstMayFinish;
          return brand.render(input);
        },
      }),
    };
    const requestContext = new RequestContext();
    const render = tool(rendering, [["call-1", "call-2"]]);
    const second = render({ image: { ...checklist, title: "Segunda" } }, requestContext, "call-2");
    const first = render({ image: { ...checklist, title: "Primeira" } }, requestContext, "call-1");
    await vi.waitFor(() => expect(media.objects.size).toBe(1));
    finishFirst();
    expect(await first).toMatchObject({ imageNumber: 1 });
    expect(await second).toMatchObject({ imageNumber: 2 });
    expect(renderedImages(requestContext).map((image) => image.mediaId)).toEqual(["media-2", "media-1"]);
  });

  it("refuses invalid input as a tool error and uploads nothing", async () =>
  {
    const requestContext = new RequestContext();
    const result = await tool()({ image: { template: "list" } }, requestContext, "call-1");
    expect(isValidationError(result)).toBe(true);
    expect(media.objects.size).toBe(0);
    expect(renderedImages(requestContext)).toEqual([]);
  });

  it("fails as a tool error when the upload fails, and numbers nothing", async () =>
  {
    media.failure = new Error("Storage unavailable");
    const requestContext = new RequestContext();
    await expect(tool()({ image: checklist }, requestContext, "call-1")).rejects.toThrow(
      "Storage unavailable",
    );
    expect(renderedImages(requestContext)).toEqual([]);
  });
});

describe("resolveRenderedImages", () =>
{
  it("names only images the run rendered, and skips the calls that failed", async () =>
  {
    const requestContext = new RequestContext();
    await tool()({ image: checklist }, requestContext, "call-1");
    await tool()({ image: { template: "list" } }, requestContext, "call-2");
    await tool()({ image: checklist }, requestContext, "call-3");
    const resolved = resolveRenderedImages(requestContext, [2, 1]);
    expect(resolved).toEqual(["media-2", "media-1"]);
    expect(resolveRenderedImages(requestContext, [3])).toEqual({
      refused: "Image 3 was not rendered in this run; the rendered images are 1, 2. Nothing was sent.",
    });
  });
});

describe("the look of the images", () =>
{
  it("is the library's neutral one, twice as dense, until the application sets its colors", () =>
  {
    expect(renderers.forLocale("pt-BR").theme).toEqual({ ...defaultTheme, scale: 2, locale: "pt-BR" });
    expect(renderers.forLocale("pt-BR")).toBe(renderers.forLocale("pt-BR"));
    const branded = new RichReplyRenderers({ accent: "#ffa087" }).forLocale("es").theme;
    expect(branded.colors).toEqual({ ...defaultTheme.colors, accent: "#ffa087" });
    expect(branded.locale).toBe("es");
  });
});
