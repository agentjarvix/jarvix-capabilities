import { CapabilityManifestSchema, runtimeExtensionKey } from "@agentjarvix/sdk/capability";
import { Ajv2020 } from "ajv/dist/2020.js";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Base, conversationRun } from "./support.ts";

const dudaId = "019b0000-0000-7000-8000-000000000002";
const carla = { externalPersonId: "carla-12" };
const duda = { personId: dudaId };
const answerers = [carla, duda];
const summary = "Ana quer cancelar o plano. Já expliquei a multa, falta combinar a data.";

describe("the package", () =>
{
  const { [runtimeExtensionKey]: runtime } = CapabilityManifestSchema.parse(
    JSON.parse(readFileSync(new URL("../plugin.json", import.meta.url), "utf8")),
  ).extensions;

  it("joins the turns of private and group conversations, and calls no model", () =>
  {
    expect(runtime.runs).toEqual({ conversation: ["CONVERSATION"] });
    expect(readdirSync(new URL("../skills", import.meta.url))).toEqual(Object.keys(runtime.runs));
    expect(runtime.wakes).toEqual([{ on: "MESSAGE", scope: "ANY" }]);
    expect(runtime.modelAliases).toEqual([]);
    expect(runtime.needsWork).toBe(false);
  });

  it.each([
    [true, {}],
    [true, { answerers, teamMayReturn: true, validOutsideHours: true }],
    [false, { answerers: [{ id: "carla-12" }] }],
    [false, { answerers: [{ externalPersonId: " " }] }],
    [false, { answerers: [{ externalPersonId: "a".repeat(201) }] }],
    [false, { answerers: [{ personId: "carla-12" }] }],
    [false, { answerers: [{ ...carla, ...duda }] }],
    [false, { answerer: [carla] }],
  ])(
    "refuses in its manifest what its turns could not read: accepted %s, case %#",
    async (accepted, settings) =>
    {
      expect(new Ajv2020().validate(runtime.settings ?? false, settings)).toBe(accepted);
      const tools = new Base().tools(conversationRun({ settings }));
      await (accepted ? expect(tools).resolves.toBeDefined() : expect(tools).rejects.toThrow());
    },
  );
});

describe("hand_over", () =>
{
  it("exists only in a conversation's turn, and only when the application named someone", async () =>
  {
    const base = new Base();
    const settings = { answerers };
    expect(await base.tools(conversationRun())).toEqual([]);
    expect(await base.tools(conversationRun({ settings: { answerers: [] } }))).toEqual([]);
    expect(await base.tools(conversationRun({ settings }))).toEqual(["hand_over"]);
    expect(await base.tools(conversationRun({ settings, scope: "GROUP" }))).toEqual(["hand_over"]);
    for (const kind of ["WORK", "COMPOSITION", "CAPTURE"] as const)
    {
      expect(await base.tools(conversationRun({ settings, kind }))).toEqual([]);
    }
  });

  it.each([
    ["the application's order when the instructions name nobody", null, [carla, duda]],
    ["whom the instructions name, in their order", [dudaId, "carla-12"], [duda, carla]],
    ["only whom the instructions name", [dudaId], [duda]],
  ])("tries %s", async (_case, chosen, tried) =>
  {
    const base = new Base();
    const passed = { status: "PASSED", answererName: "Carla", sendsAt: null } as const;
    base.handOver.mockResolvedValue(passed);
    const run = conversationRun({ settings: { answerers } });
    expect(await base.call(run, "hand_over", { summary, answerers: chosen })).toEqual(passed);
    expect(base.handOver.mock.calls.map(([handover]) => handover)).toEqual([
      { summary, answerers: tried, validOutsideHours: false },
    ]);
  });

  it("passes nothing to someone whom the application did not name", async () =>
  {
    const base = new Base();
    const run = conversationRun({ settings: { answerers } });
    expect(await base.call(run, "hand_over", { summary, answerers: ["carla-12", "bruno-9"] })).toEqual({
      status: "REFUSED",
      reason: "UNKNOWN_ANSWERER",
      detail: `Nobody who may answer has the id bruno-9. Nothing was passed. Valid ids: carla-12, ${dudaId}.`,
    });
    expect(base.handOver).not.toHaveBeenCalled();
  });

  it("lets the summary go out at any hour only by the application's rule", async () =>
  {
    const base = new Base();
    base.handOver.mockResolvedValue({ status: "PASSED", answererName: null, sendsAt: null });
    const run = conversationRun({ settings: { answerers, validOutsideHours: true } });
    await base.call(run, "hand_over", { summary, answerers: null });
    expect(base.handOver.mock.calls[0]?.[0].validOutsideHours).toBe(true);
    // The model has no say in it: a call that brings it is refused before anything is passed.
    await base.call(conversationRun({ settings: { answerers } }), "hand_over", {
      summary,
      answerers: null,
      validOutsideHours: true,
    });
    expect(base.handOver).toHaveBeenCalledTimes(1);
  });

  it("tells the model when the team gets the summary, and why nothing was passed", async () =>
  {
    const base = new Base();
    const run = conversationRun({ settings: { answerers } });
    const waits = { status: "PASSED", answererName: "Carla", sendsAt: "2026-12-28T11:00:00.000Z" } as const;
    const refused = { status: "REFUSED", reason: "NO_ANSWERER", detail: "Nobody can be reached." } as const;
    base.handOver.mockResolvedValueOnce(waits).mockResolvedValueOnce(refused);
    expect(await base.call(run, "hand_over", { summary, answerers: null })).toEqual(waits);
    expect(await base.call(run, "hand_over", { summary, answerers: null })).toEqual(refused);
  });
});

describe("give_back", () =>
{
  const settings = { answerers, teamMayReturn: true };
  const asCarla = { settings, externalPersonId: "carla-12" };
  const listed = [
    { conversationId: "conversation-ana", name: "Ana" },
    { conversationId: "conversation-unknown", name: null },
  ];

  it.each([
    ["the application's id", asCarla],
    ["the Runtime's id", { settings, personId: dudaId }],
  ])("is for whom the application named by %s", async (_case, change) =>
  {
    const base = new Base();
    base.withTeam.mockResolvedValue(listed);
    const run = conversationRun(change);
    expect(await base.tools(run)).toEqual(["hand_over", "give_back"]);
    expect(await base.capability.context?.(run)).toEqual({
      conversationsWithTeam: [{ index: 0, name: "Ana" }, { index: 1, name: null }],
    });
  });

  it.each(
    [
      ["the application does not let the team return", { ...asCarla, settings: { answerers } }],
      ["the person is not one whom it named", { settings, externalPersonId: "ana-3" }],
      ["the person has no id of the application", { settings }],
      ["they write in a group", { ...asCarla, scope: "GROUP" }],
    ] as const,
  )("is not there, nor the list, when %s", async (_case, change) =>
  {
    const base = new Base();
    const run = conversationRun(change);
    expect(await base.tools(run)).toEqual(["hand_over"]);
    expect(await base.capability.context?.(run)).toEqual({});
    expect(base.withTeam).not.toHaveBeenCalled();
  });

  it("returns the conversation of that position in the list", async () =>
  {
    const base = new Base();
    base.withTeam.mockResolvedValue(listed);
    base.giveBack.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const run = conversationRun(asCarla);
    await base.capability.context?.(run);
    expect(await base.call(run, "give_back", { index: 0 })).toEqual({ returned: true });
    // Someone else returned it meanwhile.
    expect(await base.call(run, "give_back", { index: 0 })).toEqual({
      returned: false,
      reason: "NOT_WITH_TEAM",
    });
    expect(base.giveBack.mock.calls.map(([conversationId]) => conversationId)).toEqual([
      "conversation-ana",
      "conversation-ana",
    ]);
  });

  it("changes nothing for a position outside the list", async () =>
  {
    const base = new Base();
    base.withTeam.mockResolvedValue(listed);
    const run = conversationRun(asCarla);
    expect(await base.call(run, "give_back", { index: 0 })).toEqual({
      returned: false,
      reason: "UNKNOWN_INDEX",
    });
    await base.capability.context?.(run);
    expect(await base.call(run, "give_back", { index: 2 })).toEqual({
      returned: false,
      reason: "UNKNOWN_INDEX",
    });
    expect(base.giveBack).not.toHaveBeenCalled();
  });
});
