import { CapabilityManifestSchema, runtimeExtensionKey } from "@agentjarvix/sdk/capability";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("the interview package", () =>
{
  const { [runtimeExtensionKey]: runtime } =
    CapabilityManifestSchema.parse(JSON.parse(read("plugin.json"))).extensions;

  const text = read("skills/work/SKILL.md");

  it("is made only of instructions", () =>
  {
    expect(runtime.kind).toBe("CORE");
    expect(runtime.entry).toBeUndefined();
    expect(runtime.requires).toEqual([]);
    expect(runtime.needsWork).toBe(true);
  });

  it("brings each text that its manifest gives to a run, and only to the runs of a work", () =>
  {
    expect(readdirSync(new URL("../skills", import.meta.url))).toEqual(Object.keys(runtime.runs));
    expect(runtime.runs).toEqual({ work: ["WORK"] });
  });

  it("finds out what the application asks for in a resultSchema, and gives it back as data", () =>
  {
    for (
      const sentence of [
        "When these instructions end with a resultSchema, the application wants to know what its fields describe, and you find it out by talking, as an interview.",
        "Close it with the data that you gathered.",
        "When a required field is missing, the interview is incomplete: close the work as FAILED, still with the data that you have.",
      ]
    ) expect(text).toContain(sentence);
  });

  it.each<[string, readonly string[]]>([
    ["finds out what the goal of the work says", [
      "When they do not, but the goal of this work is to know what one or more people answer, such as what each guest does not eat, it is an interview too: what the goal says is what you have to find out.",
    ]],
    ["stays out of any other work", [
      "Any other work is not an interview, and none of this applies to it.",
    ]],
    ["insists with nobody, because no application said what is required", [
      "Without a resultSchema, nothing is required.",
    ]],
    ["asks each person and ends with what each one answered", [
      "Without a resultSchema, ask each person whom the goal names, and keep apart what each one answered.",
      "say what each person answered, by their name, and who had not answered by then or did not want to say it",
    ]],
    ["closes when everyone answered or at the deadline, and names whoever had not answered by then", [
      "Close the work when everyone answered or did not want to, or when its deadline passes.",
      "who had not answered by then or did not want to say it",
    ]],
    [
      "tells the requester once, at the end of the wait, what it has and who is missing, and asks what to do",
      [
        "When that wait ends and someone is still missing, tell the requester once what each person answered so far, by their name, and who is still missing, and ask whether to insist or to close.",
        "Close it when they say to close, or when everyone has answered.",
      ],
    ],
    ["has the model write no schema and no data", [
      "Give no data, and never write a schema yourself.",
    ]],
  ])("without a resultSchema, %s", (_rule, sentences) =>
  {
    for (const sentence of sentences) expect(text).toContain(sentence);
  });
});
