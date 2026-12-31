import {
  CapabilityManifestSchema,
  runtimeExtensionKey,
  type SpecialistRefusal,
} from "@agentjarvix/sdk/capability";
import { Ajv2020 } from "ajv/dist/2020.js";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Base, runOf } from "./support.ts";

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const defaults = {
  perPersonInDay: 3,
  busyInWindow: 3,
  busyWindowMinutes: 60,
  atOnceInTenant: 3,
  timeLimitSeconds: 3600,
};
const task = {
  task: "Compare the three quotes and give the total of each one, in Portuguese.",
  files: [{ searchId: "019b0000-0000-7000-8000-0000000000aa", number: 2 }],
  documents: ["ficha-de-cadastro#1"],
};
const dayLimit: SpecialistRefusal = {
  status: "REFUSED",
  reason: "DAY_LIMIT",
  until: "2027-01-05T12:00:00.000Z",
  detail: "Tell them when they may ask again.",
};

describe("the coding package", () =>
{
  const { [runtimeExtensionKey]: runtime } =
    CapabilityManifestSchema.parse(JSON.parse(read("plugin.json"))).extensions;

  it("needs work, stays out of what another capability opened, and leaves who may ask to itself", () =>
  {
    expect(runtime).toMatchObject({
      kind: "CORE",
      needsWork: true,
      joinsOpenedWork: false,
      // With it, the Runtime would read whoMayAsk by its own rule, which has no owner.
      opensWork: false,
    });
  });

  it("has a text for each run that it names", () =>
  {
    expect(runtime.runs).toEqual({ conversation: ["CONVERSATION"], work: ["WORK"] });
    expect(readdirSync(new URL("../skills", import.meta.url))).toEqual(Object.keys(runtime.runs));
  });

  it("uses the defaults that its manifest shows", async () =>
  {
    const settings = {};
    new Ajv2020({ useDefaults: true }).validate(runtime.settings ?? false, settings);
    expect(settings).toEqual({ whoMayAsk: "anyone", ...defaults });
    const base = new Base();
    await base.call(runOf("WORK"), task);
    expect(base.give.mock.calls[0]?.[1]).toEqual(defaults);
  });

  it.each([
    [true, { whoMayAsk: "owner", perPersonInDay: 10, timeLimitSeconds: 600 }],
    [false, { whoMayAsk: "customers" }],
    [false, { perPersonInDay: 0 }],
    [false, { atOnceInTenant: 1.5 }],
    [false, { timeLimitSeconds: 59 }],
    [false, { moneyLimit: 3 }],
  ])(
    "refuses in its manifest what its runs could not read: accepted %s, case %#",
    async (accepted, settings) =>
    {
      expect(new Ajv2020().validate(runtime.settings ?? false, settings)).toBe(accepted);
      const context = async () => await new Base().capability.context?.(runOf("CONVERSATION", settings));
      await (accepted ? expect(context()).resolves.toBeDefined() : expect(context()).rejects.toThrow());
    },
  );

  it("never names the product behind it, in anything that it ships", () =>
  {
    const shipped = [
      "README.md",
      "package.json",
      "plugin.json",
      ...["src", "skills/conversation", "skills/work"].flatMap((folder) =>
        readdirSync(new URL(`../${folder}`, import.meta.url)).map((file) => `${folder}/${file}`)
      ),
    ];
    for (const file of shipped) expect(read(file), file).not.toMatch(/codex|openai|chatgpt/iu);
  });

  it("gives the same work again, in silence, when the wait ends without a result", () =>
  {
    const work = read("skills/work/SKILL.md");
    expect(work).toContain("its wait ended and there is no serviceResult");
    expect(work).toContain(
      "Call give_to_specialist again with the same task, files and documents, and write nothing to the person",
    );
  });
});

describe("a turn of the conversation", () =>
{
  it("knows that the person may ask, and changes nothing", async () =>
  {
    const base = new Base();
    const run = runOf("CONVERSATION", { perPersonInDay: 5 });
    expect(await base.capability.context?.(run)).toEqual({ specialist: { available: true } });
    expect(base.standing.mock.calls).toEqual([[{ ...defaults, perPersonInDay: 5 }, run.requestContext]]);
    expect(base.give).not.toHaveBeenCalled();
    expect(await base.tools(run)).toEqual([]);
  });

  it("knows the refusal, and when the person may ask again", async () =>
  {
    const base = new Base();
    base.standing.mockResolvedValue({ asker: "ANYONE", refusal: dayLimit });
    expect(await base.capability.context?.(runOf("CONVERSATION"))).toEqual({
      specialist: { available: false, reason: "DAY_LIMIT", until: dayLimit.until, detail: dayLimit.detail },
    });
  });

  it.each(
    [
      ["anyone", "ANYONE", true],
      ["team", "ANYONE", false],
      ["team", "TEAM", true],
      ["team", "OWNER", true],
      ["owner", "TEAM", false],
      ["owner", "OWNER", true],
    ] as const,
  )("with whoMayAsk %s, tells %s that they may ask: %s", async (whoMayAsk, asker, available) =>
  {
    const base = new Base();
    base.standing.mockResolvedValue({ asker, refusal: null });
    expect(await base.capability.context?.(runOf("CONVERSATION", { whoMayAsk }))).toMatchObject({
      specialist: available ? { available } : { available, reason: "NOT_ALLOWED", until: null },
    });
  });

  it("does not tell the limit of the day to someone who may not ask at all", async () =>
  {
    const base = new Base();
    base.standing.mockResolvedValue({ asker: "ANYONE", refusal: dayLimit });
    expect(await base.capability.context?.(runOf("CONVERSATION", { whoMayAsk: "owner" }))).toMatchObject({
      specialist: { reason: "NOT_ALLOWED" },
    });
  });
});

describe("a run of a work", () =>
{
  it("gives the task, the files, the documents and the limits, and says that it started", async () =>
  {
    const base = new Base();
    const run = runOf("WORK", { atOnceInTenant: 1 });
    const { signal } = new AbortController();
    expect(await base.tools(run)).toEqual(["give_to_specialist"]);
    expect(await base.call(run, task, signal)).toMatchObject({ status: "GIVEN", inLine: false });
    expect(base.give.mock.calls).toEqual([[
      task,
      { ...defaults, atOnceInTenant: 1 },
      run.requestContext,
      signal,
    ]]);
    expect(base.standing).not.toHaveBeenCalled();
  });

  it("asks for a form of the business by its key, and for one file back", () =>
  {
    const tool = read("src/give-to-specialist.ts");
    expect(tool).toContain("an empty form to fill in or a template");
    expect(tool).toContain("deliver one file; when there are several, one zip");
    expect(read("skills/work/SKILL.md")).toContain("whose key goes in documents");
  });

  it("asks to tell the person that it takes longer only when others are ahead", async () =>
  {
    const base = new Base();
    base.give.mockResolvedValue({ status: "GIVEN", inLine: true });
    const longer: unknown = expect.stringContaining("takes longer");
    expect(await base.call(runOf("WORK"), task)).toEqual({ status: "GIVEN", inLine: true, detail: longer });
  });

  it("gives back the refusal as it came", async () =>
  {
    const base = new Base();
    base.give.mockResolvedValue(dayLimit);
    expect(await base.call(runOf("WORK"), task)).toEqual(dayLimit);
  });

  it("gives nothing for someone who may not ask", async () =>
  {
    const base = new Base();
    base.standing.mockResolvedValue({ asker: "TEAM", refusal: null });
    expect(await base.call(runOf("WORK", { whoMayAsk: "owner" }), task)).toMatchObject({
      status: "REFUSED",
      reason: "NOT_ALLOWED",
    });
    expect(base.give).not.toHaveBeenCalled();
    await base.call(runOf("WORK", { whoMayAsk: "team" }), task);
    expect(base.give).toHaveBeenCalledOnce();
  });

  it("says that nobody asked, when the work has no person", async () =>
  {
    const base = new Base();
    const nobody: SpecialistRefusal = { ...dayLimit, reason: "NO_PERSON", until: null };
    base.standing.mockResolvedValue({ asker: "ANYONE", refusal: nobody });
    expect(await base.call(runOf("WORK", { whoMayAsk: "team" }), task)).toEqual(nobody);
    expect(base.give).not.toHaveBeenCalled();
  });

  it("gives nothing after the run was stopped", async () =>
  {
    const base = new Base();
    await expect(base.call(runOf("WORK"), task, AbortSignal.abort(new Error("Stopped")))).rejects.toThrow(
      "Stopped",
    );
    expect(base.give).not.toHaveBeenCalled();
  });
});

it.each(["COMPOSITION", "CAPTURE"] as const)("brings nothing to a run of %s", async (kind) =>
{
  const base = new Base();
  expect(await base.tools(runOf(kind))).toEqual([]);
  expect(await base.capability.context?.(runOf(kind))).toEqual({});
});

it("brings nothing where the server has no specialist", async () =>
{
  const base = new Base(null);
  expect(await base.tools(runOf("WORK"))).toEqual([]);
  expect(await base.capability.context?.(runOf("CONVERSATION"))).toEqual({});
});
