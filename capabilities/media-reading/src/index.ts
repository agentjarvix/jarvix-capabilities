import { type CapabilityRun, defineCapability, MediaInferenceError } from "@agentjarvix/sdk/capability";
import { z } from "zod";
import { DoclingPdfConversion, DoclingRequestOptionsSchema } from "./docling-pdf-conversion.ts";
import { CloudflareMediaInference } from "./media-inference.ts";
import { hasPdfContent } from "./pdf-content.ts";
import { transcriptionHints } from "./transcription-hints.ts";

const JsonSettingSchema = z.string().transform((value, context): unknown =>
{
  try
  {
    const parsed: unknown = JSON.parse(value);
    return parsed;
  }
  catch
  {
    context.addIssue({ code: "custom", message: "Expected valid JSON configuration" });
    return z.NEVER;
  }
});

const EnvironmentSchema = z.object({
  DOCLING_URL: z.url({ protocol: /^https?$/u }),
  DOCLING_API_KEY: z.string().trim().min(1),
  DOCLING_TIMEOUT_MS: z.coerce.number().int().positive().max(2147483647).default(300000),
  DOCLING_REQUEST_OPTIONS: JsonSettingSchema.pipe(DoclingRequestOptionsSchema).prefault("{}"),
});

export default defineCapability((host) =>
{
  const environment = EnvironmentSchema.parse(host.environment);
  const pdf = new DoclingPdfConversion({
    url: environment.DOCLING_URL,
    apiKey: environment.DOCLING_API_KEY,
    timeoutMs: environment.DOCLING_TIMEOUT_MS,
    options: environment.DOCLING_REQUEST_OPTIONS,
  });
  const inference = async (alias: string, run: CapabilityRun): Promise<CloudflareMediaInference> =>
    new CloudflareMediaInference(await host.workersAi(alias, run.requestContext));
  return {
    mediaReading: (run) => ({
      transcribe: async (chunks, signal, context) =>
        (await inference("audio", run)).transcribe(chunks, signal, transcriptionHints(context)),
      describe: async (chunks, contentType, signal) =>
        (await inference("photos", run)).describe(chunks, contentType, signal),
      convertPdf: async (chunks, signal) =>
      {
        const text = await pdf.pdfToMarkdown(chunks, signal);
        if (!hasPdfContent(text)) throw new MediaInferenceError("The PDF has no text");
        return text;
      },
    }),
  };
});
