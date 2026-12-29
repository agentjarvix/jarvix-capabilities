import {
  type CapabilityDataOwner,
  type CapabilityHost,
  type CapabilityManifest,
  CapabilityManifestSchema,
  type CapabilityMediaStore,
  type CapabilityRun,
  type JsonObject,
  renderedImages,
  type RuntimeCapability,
  runtimeExtensionKey,
} from "@agentjarvix/sdk/capability";
import { RequestContext } from "@mastra/core/request-context";
import { noopObserve, type ToolExecutionContext } from "@mastra/core/tools";
import { expect, it, vi } from "vitest";
import { z } from "zod";
import manifest from "../plugin.json" with { type: "json" };
import images from "../src/index.ts";
import { FontSchema } from "../src/rich-reply-renderers.ts";

const conversationId = "019b0000-0000-7000-8000-000000000002";
const workId = "019b0000-0000-7000-8000-000000000003";
const personId = "019b0000-0000-7000-8000-000000000004";
const image = { template: "list", title: "Hoje", items: [{ text: "Pagar a luz", checked: false }] };
const ToolSchema = z.object({ execute: z.custom<(input: unknown, context: unknown) => Promise<unknown>>() });

function run(kind: CapabilityRun["kind"], settings: JsonObject = {}): CapabilityRun
{
  return {
    kind,
    scope: "PRIVATE",
    ownConversation: true,
    identifiedSpeaker: false,
    personId: null,
    externalPersonId: null,
    tenantId: "019b0000-0000-7000-8000-000000000001",
    owner: { conversationId },
    workCapability: null,
    wakeId: null,
    locale: "pt-BR",
    timeZone: "America/Sao_Paulo",
    timerBinding: null,
    settings,
    requestContext: new RequestContext(),
  };
}

async function render(capability: RuntimeCapability, turn: CapabilityRun): Promise<void>
{
  const tool = ToolSchema.parse((await capability.tools?.(turn))?.["render_image"]);
  await tool.execute(
    { image },
    z.custom<ToolExecutionContext>().parse({
      requestContext: turn.requestContext,
      observe: noopObserve,
      agent: {
        toolCallId: "call-1",
        messages: [],
        suspend: () => Promise.resolve(),
        getMessages: () => [{
          id: "assistant-message",
          role: "assistant",
          content: {
            format: 2,
            parts: [
              { type: "step-start" },
              {
                type: "tool-invocation",
                toolInvocation: {
                  state: "call",
                  toolCallId: "call-1",
                  toolName: "render_image",
                  args: { image },
                },
              },
            ],
          },
        }],
      },
    }),
  );
}

it("declares a valid manifest, with the font and the colors as its settings", () =>
{
  const parsed: CapabilityManifest = CapabilityManifestSchema.parse(manifest);
  expect(parsed.extensions[runtimeExtensionKey]).toMatchObject({
    kind: "CORE",
    modelAliases: [],
    needsWork: false,
  });
  expect(Object.keys(manifest.extensions[runtimeExtensionKey].settings.properties)).toEqual([
    "font",
    "colors",
  ]);
});

it("renders in every kind of run, and stores the image for the run's owner", async () =>
{
  const store = vi.fn<CapabilityMediaStore["store"]>().mockResolvedValue({ mediaId: "media-1" });
  const capability = images(z.custom<CapabilityHost>().parse({ media: { store } }));
  for (const kind of ["CONVERSATION", "WORK", "COMPOSITION"] as const)
  {
    expect(Object.keys(await capability.tools?.(run(kind)) ?? {})).toEqual(["render_image"]);
  }
  const turn = run("CONVERSATION", { colors: { accent: "#ffa087" } });
  await render(capability, turn);
  expect(store).toHaveBeenCalledExactlyOnceWith(
    expect.any(Uint8Array),
    "image/png",
    { conversationId },
    turn.requestContext,
  );
  expect(renderedImages(turn.requestContext)).toEqual([{ imageNumber: 1, mediaId: "media-1" }]);
});

it.each<CapabilityDataOwner>([{ workId }, { workId, personId }])(
  "stores the image of a work under that work, and under the person it is for: %o",
  async (owner) =>
  {
    const store = vi.fn<CapabilityMediaStore["store"]>().mockResolvedValue({ mediaId: "media-1" });
    const capability = images(z.custom<CapabilityHost>().parse({ media: { store } }));
    const turn = { ...run("WORK"), owner };
    await render(capability, turn);
    expect(store).toHaveBeenCalledExactlyOnceWith(
      expect.any(Uint8Array),
      "image/png",
      owner,
      turn.requestContext,
    );
  },
);

it("draws with the font that the application chose, and with the neutral one without a choice", async () =>
{
  const store = vi.fn<CapabilityMediaStore["store"]>().mockResolvedValue({ mediaId: "media-1" });
  const capability = images(z.custom<CapabilityHost>().parse({ media: { store } }));
  for (const settings of [{}, { font: "Inter" }, { font: "DM Sans" }])
  {
    await render(capability, run("CONVERSATION", settings));
  }
  const [neutral, inter, chosen] = store.mock.calls.map(([png]) => Buffer.from(png).toString("base64"));
  expect(inter).toBe(neutral);
  expect(chosen).not.toBe(neutral);
  expect(manifest.extensions[runtimeExtensionKey].settings.properties.font.enum).toEqual(FontSchema.options);
  expect(() => capability.tools?.(run("CONVERSATION", { font: "Comic Sans" }))).toThrow("font");
});

it("refuses a color that is not one", () =>
{
  const capability = images(z.custom<CapabilityHost>().parse({}));
  expect(() => capability.tools?.(run("CONVERSATION", { colors: { accent: "orange" } }))).toThrow("accent");
});
