import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { afterEach, expect, it, vi } from "vitest";
import { DoclingPdfConversion, DoclingRequestOptionsSchema } from "../src/docling-pdf-conversion.ts";

const url = "http://docling.invalid";
const apiKey = "synthetic-docling-key";

afterEach(() => vi.restoreAllMocks());

it.each([
  ["docling-text.pdf", "# Synthetic statement\n\nTotal: R$ 120,00"],
  [
    "docling-scan.pdf",
    "# Synthetic scanned statement\n\n| Total |\n| --- |\n| R$ 213,58 |\n\n<!-- image -->",
  ],
])("streams %s and retrieves its Markdown through the asynchronous API", async (name, markdown) =>
{
  const options = DoclingRequestOptionsSchema.parse({ images_scale: 2, table_mode: "accurate" });
  const converter = new DoclingPdfConversion({ url, apiKey, timeoutMs: 5000, options });
  const fixture = new URL(`./fixtures/${name}`, import.meta.url);
  const expectedBytes = await readFile(fixture);
  const expectedPaths = [
    "/v1/convert/file/async",
    "/v1/status/poll/synthetic-task",
    "/v1/result/synthetic-task",
  ];
  const requests: string[] = [];
  const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (target, request) =>
  {
    const endpoint = new URL(target instanceof Request ? target.url : target);
    expect(endpoint.origin).toBe(url);
    expect(new Headers(request?.headers).get("x-api-key")).toBe(apiKey);
    expect(request?.redirect).toBe("error");
    requests.push(endpoint.pathname);
    if (endpoint.pathname === expectedPaths[0])
    {
      expect(request?.method).toBe("POST");
      const form = await new Response(request?.body, { headers: request?.headers ?? {} }).formData();
      for (const [name, value] of Object.entries(options)) expect(form.get(name)).toBe(String(value));
      const pdf = form.get("files");
      if (!(pdf instanceof File)) throw new Error("Docling did not receive a file");
      expect(pdf.name).toBe("document.pdf");
      expect(pdf.type).toBe("application/pdf");
      expect(Buffer.from(await pdf.arrayBuffer())).toEqual(expectedBytes);
      return Response.json({ task_id: "synthetic-task", task_status: "pending" });
    }
    if (endpoint.pathname === expectedPaths[1])
    {
      return Response.json({ task_id: "synthetic-task", task_status: "success" });
    }
    if (endpoint.pathname === expectedPaths[2])
    {
      return Response.json({ status: "success", document: { md_content: markdown }, errors: [] });
    }
    throw new Error("Unexpected conversion request");
  });

  expect(
    await converter.pdfToMarkdown(
      createReadStream(fixture, { highWaterMark: 257 }),
      AbortSignal.timeout(5000),
    ),
  )
    .toBe(markdown);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(requests).toEqual(expectedPaths);
});

async function* syntheticBytes(): AsyncGenerator<Uint8Array>
{
  await Promise.resolve();
  yield Buffer.from("%PDF-1.4");
}

it("maps a terminal failure to a media inference error without trying to fetch a result", async () =>
{
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({ task_id: "synthetic-task", task_status: "failure" }),
  );
  const converter = new DoclingPdfConversion({
    url,
    apiKey,
    timeoutMs: 5000,
    options: DoclingRequestOptionsSchema.parse({}),
  });
  await expect(converter.pdfToMarkdown(syntheticBytes(), new AbortController().signal))
    .rejects.toThrow("Docling conversion ended with status failure");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("applies one deadline across the upload and pending conversion", async () =>
{
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({ task_id: "synthetic-task", task_status: "pending" }),
  );
  const converter = new DoclingPdfConversion({
    url,
    apiKey,
    timeoutMs: 40,
    options: DoclingRequestOptionsSchema.parse({}),
  });
  await expect(converter.pdfToMarkdown(syntheticBytes(), new AbortController().signal))
    .rejects.toThrow("Docling conversion timed out");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("propagates caller cancellation rather than recording an unreadable PDF", async () =>
{
  const controller = new AbortController();
  const reason = new Error("Case turn ended");
  vi.spyOn(globalThis, "fetch").mockImplementationOnce(() =>
  {
    controller.abort(reason);
    return Promise.reject(reason);
  });
  const converter = new DoclingPdfConversion({
    url,
    apiKey,
    timeoutMs: 5000,
    options: DoclingRequestOptionsSchema.parse({}),
  });
  await expect(converter.pdfToMarkdown(syntheticBytes(), controller.signal)).rejects.toBe(reason);
});
