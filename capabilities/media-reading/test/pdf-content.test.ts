import { expect, it } from "vitest";
import { hasPdfContent } from "../src/pdf-content.ts";

it.each([
  "# Relatório\n## Página 1\n<!-- image -->",
  "# documento.pdf\n## Metadata\n- PDFFormatVersion=1.4\n## Contents\n### Page 1",
  "Metadata\n========\nProducer: Synthetic PDF\nContents\n========\n![Chart placeholder](chart.png)",
])("finds no content in %s", (markdown) =>
{
  expect(hasPdfContent(markdown)).toBe(false);
});

it("finds the table cells beside a chart placeholder", () =>
{
  const markdown = "# Fatura\n\n| Total | Valor |\n| --- | --- |\n| Fatura | R$ 120,00 |\n\n<!-- image -->";
  expect(hasPdfContent(markdown)).toBe(true);
});
