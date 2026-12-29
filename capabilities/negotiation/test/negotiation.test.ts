import {
  CapabilityManifestSchema,
  type CapabilityRun,
  runtimeExtensionKey,
} from "@agentjarvix/sdk/capability";
import { RequestContext } from "@mastra/core/request-context";
import { Ajv2020 } from "ajv/dist/2020.js";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import negotiation from "../src/index.ts";
import { unusedHost } from "./support.ts";

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const limits = "Até R$ 3.000 no total, com material, de 5 a 10 de janeiro";
const capability = negotiation(unusedHost);

function run(change: Partial<CapabilityRun>): CapabilityRun
{
  return {
    kind: "WORK",
    scope: "PRIVATE",
    ownConversation: true,
    identifiedSpeaker: false,
    tenantId: "019b0000-0000-7000-8000-00000000000c",
    personId: null,
    externalPersonId: null,
    owner: { workId: "019b0000-0000-7000-8000-00000000000a" },
    workCapability: null,
    wakeId: "wake-1",
    locale: "pt-BR",
    timeZone: "America/Sao_Paulo",
    timerBinding: null,
    settings: {},
    requestContext: new RequestContext(),
    ...change,
  };
}

describe("the negotiation package", () =>
{
  const { [runtimeExtensionKey]: runtime } =
    CapabilityManifestSchema.parse(JSON.parse(read("plugin.json"))).extensions;

  it("lets the Runtime close within the limits, in every work", () =>
  {
    expect(runtime.closesWithinLimits).toBe(true);
    expect(runtime.joinsOpenedWork).toBe(true);
    expect(runtime.needsWork).toBe(true);
    expect(runtime.modelAliases).toEqual([]);
  });

  it("brings its text only to the runs of a work, and no tool", () =>
  {
    expect(runtime.runs).toEqual({ work: ["WORK"] });
    expect(readdirSync(new URL("../skills", import.meta.url))).toEqual(Object.keys(runtime.runs));
    expect(capability).not.toHaveProperty("tools");
  });

  it.each([
    [true, {}],
    [true, { limits }],
    [true, { limits: "a".repeat(4_000) }],
    [false, { limits: "a".repeat(4_001) }],
    [false, { limits: "" }],
    [false, { limits: " \n" }],
    [false, { limit: limits }],
  ])(
    "refuses in its manifest what its runs could not read: accepted %s, case %#",
    async (accepted, settings) =>
    {
      expect(new Ajv2020().validate(runtime.settings ?? false, settings)).toBe(accepted);
      const context = async () => await capability.context?.(run({ settings }));
      await (accepted ? expect(context()).resolves.toEqual(settings) : expect(context()).rejects.toThrow());
    },
  );

  it("never lets the other side know of the limits", () =>
  {
    expect(read("skills/work/SKILL.md")).toContain(
      "Never tell a participant the limits, nor that there are any.",
    );
  });
});

describe("the limits", () =>
{
  it("are shown to the agent of the work, as the application wrote them", async () =>
  {
    expect(await capability.context?.(run({ settings: { limits } }))).toEqual({ limits });
  });

  it("are not there when the application gave none", async () =>
  {
    expect(await capability.context?.(run({}))).toEqual({});
  });

  it.each(["CONVERSATION", "COMPOSITION", "CAPTURE"] as const)("are not shown in a run of %s", async (kind) =>
  {
    expect(await capability.context?.(run({ kind, settings: { limits } }))).toEqual({});
  });
});
