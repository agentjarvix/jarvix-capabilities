import { MediaInferenceError } from "@agentjarvix/sdk/capability";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";

export const DoclingRequestOptionsSchema = z.strictObject({
  to_formats: z.literal("md").default("md"),
  md_compact_tables: z.boolean().default(true),
  image_export_mode: z.literal("placeholder").default("placeholder"),
  do_ocr: z.boolean().default(true),
  force_ocr: z.boolean().default(false),
  ocr_preset: z.string().trim().min(1).default("rapidocr"),
  table_mode: z.enum(["fast", "accurate"]).default("fast"),
  table_cell_matching: z.boolean().default(true),
  images_scale: z.number().positive().default(1.5),
  pdf_backend: z.enum([
    "docling_parse",
    "pypdfium2",
    "_docling_parse",
    "dlparse_v1",
    "dlparse_v2",
    "dlparse_v4",
  ])
    .default("docling_parse"),
});

export interface DoclingPdfConfiguration
{
  readonly url: string;
  readonly apiKey: string;
  readonly timeoutMs: number;
  readonly options: z.output<typeof DoclingRequestOptionsSchema>;
}

const TaskStatusSchema = z.enum(["pending", "started", "success", "partial_success", "skipped", "failure"]);
const TaskSchema = z.object({ task_id: z.string().min(1), task_status: TaskStatusSchema });
const ResultSchema = z.object({
  status: z.literal("success"),
  document: z.object({ md_content: z.string() }),
});
const ByteChunkSchema = z.instanceof(Uint8Array);

interface StreamingRequestInit extends RequestInit
{
  readonly duplex: "half";
}

export class DoclingPdfConversion
{
  constructor(private readonly configuration: DoclingPdfConfiguration)
  {}

  async pdfToMarkdown(chunks: AsyncIterable<Uint8Array>, signal: AbortSignal): Promise<string>
  {
    signal.throwIfAborted();
    const deadline = AbortSignal.timeout(this.configuration.timeoutMs);
    const requestSignal = AbortSignal.any([signal, deadline]);
    const boundary = `jarvix-${randomUUID()}`;
    const options = this.configuration.options;
    async function* multipart(): AsyncGenerator<Uint8Array>
    {
      for (const [name, value] of Object.entries(options))
      {
        yield Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${String(value)}\r\n`,
        );
      }
      yield Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="files"; filename="document.pdf"\r\n`
          + "Content-Type: application/pdf\r\n\r\n",
      );
      yield* chunks;
      yield Buffer.from(`\r\n--${boundary}--\r\n`);
    }
    const upload = Readable.from(multipart(), { objectMode: false });
    const iterator = upload[Symbol.asyncIterator]();
    const body = new ReadableStream<Uint8Array>({
      async pull(controller)
      {
        const next = await iterator.next();
        if (next.done) controller.close();
        else controller.enqueue(ByteChunkSchema.parse(next.value));
      },
      cancel()
      {
        upload.destroy();
      },
    });
    const submit: StreamingRequestInit = {
      method: "POST",
      headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
      body,
      duplex: "half",
    };
    try
    {
      const submitted = await this.request("/v1/convert/file/async", TaskSchema, requestSignal, submit);
      const taskId = encodeURIComponent(submitted.task_id);
      let status = submitted.task_status;
      while (status === "pending" || status === "started")
      {
        await delay(500, undefined, { signal: requestSignal });
        const task = await this.request(`/v1/status/poll/${taskId}`, TaskSchema, requestSignal);
        if (task.task_id !== submitted.task_id)
        {
          throw new MediaInferenceError("Docling returned a different task");
        }
        status = task.task_status;
      }
      if (status !== "success")
      {
        throw new MediaInferenceError(`Docling conversion ended with status ${status}`);
      }
      const result = await this.request(`/v1/result/${taskId}`, ResultSchema, requestSignal);
      return result.document.md_content;
    }
    catch (error)
    {
      signal.throwIfAborted();
      if (deadline.aborted) throw new MediaInferenceError("Docling conversion timed out", { cause: error });
      throw error;
    }
    finally
    {
      upload.destroy();
    }
  }

  private async request<Result>(
    path: string,
    schema: z.ZodType<Result>,
    signal: AbortSignal,
    options?: RequestInit,
  ): Promise<Result>
  {
    signal.throwIfAborted();
    const headers = new Headers(options?.headers);
    headers.set("X-Api-Key", this.configuration.apiKey);
    let response;
    try
    {
      response = await fetch(new URL(path, this.configuration.url), {
        ...options,
        headers,
        redirect: "error",
        signal,
      });
    }
    catch (error)
    {
      signal.throwIfAborted();
      if (!(error instanceof TypeError)) throw error;
      throw new MediaInferenceError("Docling request unavailable", { cause: error });
    }
    if (!response.ok)
    {
      await response.body?.cancel();
      throw new MediaInferenceError(`Docling request failed with status ${String(response.status)}`);
    }
    let body: unknown;
    try
    {
      body = await response.json();
    }
    catch (error)
    {
      signal.throwIfAborted();
      if (!(error instanceof SyntaxError || error instanceof TypeError)) throw error;
      throw new MediaInferenceError("Docling response could not be read as JSON", { cause: error });
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new MediaInferenceError("Invalid Docling response");
    signal.throwIfAborted();
    return parsed.data;
  }
}
