import { defineCapability } from "@agentjarvix/sdk/capability";
import { z } from "zod";
import { FontSchema, RichReplyRenderers } from "./rich-reply-renderers.ts";
import { createRichReplyTools } from "./rich-reply-tools.ts";

const ColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/u);
const ToneSchema = z.strictObject({ background: ColorSchema, text: ColorSchema }).exactOptional();

/** The same fields as the manifest's settings. */
const SettingsSchema = z.strictObject({
  font: FontSchema.exactOptional(),
  colors: z.strictObject({
    background: ColorSchema.exactOptional(),
    surface: ColorSchema.exactOptional(),
    text: ColorSchema.exactOptional(),
    mutedText: ColorSchema.exactOptional(),
    border: ColorSchema.exactOptional(),
    accent: ColorSchema.exactOptional(),
    accentText: ColorSchema.exactOptional(),
    chart: z.array(ColorSchema).min(1).exactOptional(),
    tones: z.strictObject({
      info: ToneSchema,
      success: ToneSchema,
      warning: ToneSchema,
      danger: ToneSchema,
      neutral: ToneSchema,
    }).exactOptional(),
  }).default({}),
});

export default defineCapability((host) =>
{
  /** Each application's look is built once: fonts load when a renderer is built. */
  const looks = new Map<string, RichReplyRenderers>();
  return {
    tools: (run) =>
    {
      const { colors, font } = SettingsSchema.parse(run.settings);
      const key = JSON.stringify([font, colors]);
      const renderers = looks.get(key) ?? new RichReplyRenderers(colors, font);
      looks.set(key, renderers);
      return createRichReplyTools({
        renderers,
        locale: () => Promise.resolve(run.locale),
        store: (png, contentType, requestContext) =>
          host.media.store(png, contentType, run.owner, requestContext),
      });
    },
  };
});
