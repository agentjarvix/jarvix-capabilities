---
id: 6891ee09-c09b-41dc-ae36-7056536a7133
title: Images
status: in_progress
---
# Images

## Purpose and authority

Runtime answers with a ready image, such as a table or a chart, when it reads better than
text.

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-runtime/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Runtime](../../jarvix-runtime/docs/jarvix-runtime.spec.md) says.

## Decided

- Answers with a ready image, such as the week's sales summary.
- The images come from `rich-reply`, as in Jarvix.

## What the current Jarvix does

This part describes the current Jarvix, and is copied with its tests. Where it differs from
what is decided above, what is above wins. The [Parity list](../../jarvix-runtime/docs/parity.md) has each rule and
its test.

Many chat channels cannot show rich text, tables or charts. WhatsApp is Jarvix's
main one, and plain text or Markdown limits how structured data reads there. A Rich
Reply is an image rendered from structured data, such as a list, a table, a chart
or a status card, and sent in the conversation.

Rendering belongs to **rich-reply**, an open-source project independent of Jarvix.
This Specification owns that project's requirements as Jarvix needs them, and how
Jarvix uses it. The project owns its own design, releases and documentation.
[Agent Assistance](../../jarvix-assistant/docs/product/agent-assistance.spec.md) owns conversation and replies;
[Channel Messages](../../jarvix-runtime/docs/channels/channel-messages.spec.md) owns outbound Media.

### Rules

#### The rich-reply project

- It lives in `digows/rich-reply` on GitHub and is open source, like
  `digows/whatsapp-gateway`.
  It has no dependency on the Jarvix SDK, Mastra or any Jarvix runtime. The
  Architect develops it.
- Its audience is AI agents and their harnesses, for any channel that cannot show
  rich formatting. Its name, README and examples aim to be found and adopted by
  other projects.
- Its GitHub publication is search-optimized: the description, topics and README
  use the terms people search for, and the README shows example images as they
  appear in WhatsApp and in other common channels without rich interfaces, such as
  SMS, Signal and Telegram.
- It ships as an npm library that applications call directly; it returns PNG bytes.
  It is published on npm as `rich-reply`, starting at 0.1.0, once marketing has
  reviewed the README.
- There are two ways to describe an image:
  - **Templates:** a list or checklist, a table, a status card and a chart. The
    caller supplies only the data, and the template decides the look.
  - **Free layout:** the caller describes the layout as a JSON spec built from a
    declared component catalog. It is for content no template fits.
- A **theme** configures the look of both modes: colors, fonts and spacing apply to
  templates, to charts and to the defaults of a free layout, so an application keeps
  its identity without describing it in each request. The library ships a default
  theme; each application sets its own once. A free layout uses only the theme's
  named colors and sizes, never raw values, so a model-written layout always keeps
  the application's identity. Other products will also use rich-reply.
- Charts cover at least bar, line and pie.
- Rendering runs in-process, without a browser and with no network access at
  runtime. Fonts and the full color emoji set are bundled. Accented text, such as
  Portuguese, renders correctly. Emoji inside chart labels are not supported.
- Images are legible on a phone screen, and their height fits their content.
- It builds on maintained open-source parts instead of a new renderer. The spike
  of 2026-12-20 measured Satori with resvg for layout and ECharts for charts at
  about 35 ms per image, with images of 14 to 35 KB.

#### Jarvix's use

- Every Jarvix capability, current and future (conversation, Cases, Reminders,
  Follow-ups, summaries and whatever comes next), can reply with one or more Rich
  Replies. It is one capability available wherever Jarvix replies, not a feature
  of a few use cases.
- Jarvix sends them when a Person asks for an image, or when the model judges that
  an image renders the content better than text, such as a list, a table, a chart
  or a Case's status.
- It uses a template when one fits and the free layout otherwise.
- Jarvix marks which values are money; those always show as currency with two
  decimal places ("R$ 1.515,40", "R$ 600,00"). Other numbers keep their plain
  format ("3 visitas").
- Jarvix sends only as many images as help, with no fixed number. They go in order,
  and the short text is the first image's caption.
- A reply with Rich Replies always goes with a short text that carries the main point, such as
  "3 pendências hoje; a mais urgente é a conta de luz". In WhatsApp that text can
  be searched and quoted, and the information still arrives if the image does not.
- The look of the images is the application's: its colors and its font, given in the settings
  of this capability. The brand described below is the one of Jarvix Assistant, which gives it
  like any other application. Without a choice, the images have a neutral look.
- Jarvix's images use its brand theme, with the colors marketing defines. Jarvix's
  use goes live only once that theme exists, never with the library's default theme.
  The brand gives the background, text, accent and the DM Sans font; status tones
  and chart colors are derived from it and approved by the user on rendered
  samples. Images render at twice the base resolution, so they stay sharp on
  phones.
- Jarvix also sends Rich Replies to Providers in a Case's contact messages (first
  contact, follow-ups, questions and answers), the same way it sends their text,
  without showing them to the Person first. When the message also carries the
  Person's own photo, that photo goes first.
- A message that closes an agreement with a Provider in the Person's name (booking,
  accepting a quote, a visit, cancelling or rescheduling) stays text only: the
  Person approved the conditions, not an image.
- Jarvix uses the library in-process. The rendered image does not
  enter the model's context: the model receives a reference to the stored Media.
- The image is sent through the existing outbound Media path. The WhatsApp gateway
  needs no change.
- A Rich Reply follows the same rules as any reply: the same destination, the same
  conversation and Group rules, and the same visibility of personal information.

### Acceptance criteria

1. rich-reply installs and renders every template and a free-layout spec with no
   Jarvix dependency, no browser and no network access.
2. One theme changes the look of templates, charts and free layouts alike, with no
   change to the data or layout spec.
3. A checklist, a table, a status card, and bar, line and pie charts render legibly
   at phone width, with Portuguese accents and color emoji outside chart labels.
4. Asked "me mostra minhas pendências em imagem", Jarvix sends an image of the open
   Reminders with a short text.
5. A Rich Reply never puts the image into the model's context.
6. When rendering fails, the short text reply still reaches the Person.

### Non-goals

- Generative image models (pictures drawn by a model).
- Diagrams, such as Mermaid.
- A headless browser or an external rendering service.
- An MCP server, for now.
