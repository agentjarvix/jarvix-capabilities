import type { CapabilityHost, CapabilityRun } from "@agentjarvix/sdk/capability";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { codingRules, mayAsk, notAllowed } from "./coding-settings.ts";

const GiveToSpecialistInputSchema = z.strictObject({
  task: z.string().trim().min(1).describe(
    "Everything that the specialist has to know, as it sees nothing else of the conversation or of this work: what to do, with every fact, number and name that it needs, what each file is, and what to give back, with the language and the format. Leave out what it does not need about people.",
  ),
  files: z.array(z.strictObject({
    searchId: z.uuid().describe("The searchId that search_media gave."),
    number: z.int().positive().describe("The number that the file has in that search."),
  })).describe("The files that it needs, found with search_media. Empty when it needs none."),
});
const GiveToSpecialistOutputSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("GIVEN"), inLine: z.boolean(), detail: z.string() }),
  z.strictObject({
    status: z.literal("REFUSED"),
    reason: z.enum([
      "NOT_ALLOWED",
      "DAY_LIMIT",
      "ACCOUNT_BUSY",
      "NO_PERSON",
      "ALREADY_ANSWERED",
      "FILE",
      "UNAVAILABLE",
    ]),
    until: z.string().nullable(),
    detail: z.string(),
  }),
]);
type GiveToSpecialistOutput = z.infer<typeof GiveToSpecialistOutputSchema>;

/** What a run of a work may do: give it to the specialist, whose result wakes the work. */
export function createGiveToSpecialistTool(
  { specialist }: Pick<CapabilityHost, "specialist">,
  run: CapabilityRun,
)
{
  if (run.kind !== "WORK" || !specialist) return {};
  const { requestContext } = run;
  const { whoMayAsk, limits } = codingRules(run);
  return {
    give_to_specialist: createTool({
      id: "give_to_specialist",
      description:
        "Give this work to a specialist who writes and runs code on a computer of its own, and takes minutes. Use it to read, compare or compute over files, such as a spreadsheet of customers or three quotes; to make a file, such as a spreadsheet, a PDF or a report; or to connect an app through its API. Do not use it for a reply that cannot wait, for what your other tools already do, for work that has rules of its own, such as negotiating or following up, or to enter where there is no password, permission or API: it cannot enter either. It never talks to anyone and never acts outside: it only gives back a result. GIVEN: this work waits, and wakes with the result, so do not call work_wait. REFUSED: nothing was started, so follow the detail.",
      inputSchema: GiveToSpecialistInputSchema,
      outputSchema: GiveToSpecialistOutputSchema,
      async execute(task, { abortSignal }): Promise<GiveToSpecialistOutput>
      {
        const signal = abortSignal ?? new AbortController().signal;
        signal.throwIfAborted();
        if (whoMayAsk !== "anyone")
        {
          const { asker, refusal } = await specialist.standing(limits, requestContext);
          // Without a person there is nobody who could be allowed, and the refusal says so.
          if (refusal?.reason === "NO_PERSON") return refusal;
          if (!mayAsk(whoMayAsk, asker)) return notAllowed;
        }
        const given = await specialist.give(task, limits, requestContext, signal);
        if (given.status === "REFUSED") return given;
        return {
          status: "GIVEN",
          inLine: given.inLine,
          detail: given.inLine
            ? "Others are ahead of it. Tell the person once that it takes longer than usual, and end."
            : "The specialist started. This work wakes with the result.",
        };
      },
    }),
  };
}
