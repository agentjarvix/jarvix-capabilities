import { CapabilityManifestSchema, envoyExtensionKey } from "@jarvix/sdk/capability";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("the interview package", () =>
{
  const { [envoyExtensionKey]: envoy } =
    CapabilityManifestSchema.parse(JSON.parse(read("plugin.json"))).extensions;

  it("is made only of instructions", () =>
  {
    expect(envoy.kind).toBe("CORE");
    expect(envoy.entry).toBeUndefined();
    expect(envoy.requires).toEqual([]);
  });

  it("brings each text that its manifest gives to a run, and only to the runs of a work", () =>
  {
    expect(readdirSync(new URL("../skills", import.meta.url))).toEqual(Object.keys(envoy.runs));
    expect(envoy.runs).toEqual({ work: ["WORK"] });
  });

  it("speaks only of the work whose request asks for data back", () =>
  {
    expect(read("skills/work/SKILL.md")).toMatch(/^When these instructions end with a resultSchema, /u);
  });
});
