import { createRenderer, defineTheme, type Renderer, type ThemeOverrides } from "rich-reply";

/** The application's colors; without them, the library's own neutral look and font. */
export type ImageColors = NonNullable<ThemeOverrides["colors"]>;

/** The renderers of one look, one per locale, each built once: fonts load when it is built. */
export class RichReplyRenderers
{
  private readonly renderers = new Map<string, Renderer>();

  constructor(private readonly colors: ImageColors = {})
  {}

  forLocale(locale: string): Renderer
  {
    const existing = this.renderers.get(locale);
    if (existing !== undefined) return existing;
    const renderer = createRenderer(defineTheme({ scale: 2, colors: this.colors, locale }));
    this.renderers.set(locale, renderer);
    return renderer;
  }
}
