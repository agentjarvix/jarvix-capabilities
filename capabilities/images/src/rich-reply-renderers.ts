import { fileURLToPath } from "node:url";
import { createRenderer, defineTheme, type Renderer, type ThemeOverrides } from "rich-reply";
import { z } from "zod";

/** The fonts that an application may choose; Inter is the library's own. */
export const FontSchema = z.enum(["Inter", "DM Sans"]);
export type ImageFont = z.infer<typeof FontSchema>;

const fontFile = (file: string): string => fileURLToPath(new URL(`../fonts/${file}`, import.meta.url));

const fonts: Readonly<Record<ImageFont, NonNullable<ThemeOverrides["fonts"]>>> = {
  "Inter": {},
  "DM Sans": {
    family: "DM Sans",
    regular: fontFile("DMSans-Regular.ttf"),
    bold: fontFile("DMSans-Bold.ttf"),
  },
};

/** The application's colors; without them, the library's own neutral look and font. */
export type ImageColors = NonNullable<ThemeOverrides["colors"]>;

/** The renderers of one look, one per locale, each built once: fonts load when it is built. */
export class RichReplyRenderers
{
  private readonly renderers = new Map<string, Renderer>();

  constructor(private readonly colors: ImageColors = {}, private readonly font: ImageFont = "Inter")
  {}

  forLocale(locale: string): Renderer
  {
    const existing = this.renderers.get(locale);
    if (existing !== undefined) return existing;
    const renderer = createRenderer(
      defineTheme({ scale: 2, fonts: fonts[this.font], colors: this.colors, locale }),
    );
    this.renderers.set(locale, renderer);
    return renderer;
  }
}
