import {
  type CapabilityHost,
  CapabilityManifestSchema,
  type CapabilityRun,
  runtimeExtensionKey,
} from "@agentjarvix/sdk/capability";
import { RequestContext } from "@mastra/core/request-context";
import { expect, it } from "vitest";
import { z } from "zod";
import manifest from "../plugin.json" with { type: "json" };
import webSearch from "../src/index.ts";
import { ControlledTavilyQuota } from "./support/controlled-tavily-quota.ts";

function host(environment: CapabilityHost["environment"]): CapabilityHost
{
  return z.custom<CapabilityHost>().parse({
    name: "web-search",
    environment,
    tavilyQuota: new ControlledTavilyQuota(),
  });
}

function run(kind: CapabilityRun["kind"]): CapabilityRun
{
  return {
    kind,
    scope: "PRIVATE",
    ownConversation: true,
    identifiedSpeaker: false,
    personId: null,
    externalPersonId: null,
    tenantId: "019b0000-0000-7000-8000-000000000001",
    owner: { conversationId: "019b0000-0000-7000-8000-000000000002" },
    workCapability: null,
    wakeId: null,
    locale: "pt-BR",
    timeZone: "America/Sao_Paulo",
    timerBinding: null,
    settings: {},
    requestContext: new RequestContext(),
  };
}

it("declares a valid manifest", () =>
{
  expect(CapabilityManifestSchema.parse(manifest).extensions[runtimeExtensionKey]).toMatchObject({
    kind: "CORE",
    modelAliases: ["web-analysis"],
    needsWork: false,
  });
});

it("offers the search in conversations and work, and not in a composition", async () =>
{
  const capability = webSearch(host({ TAVILY_API_KEY: "controlled-key" }));
  expect(Object.keys(await capability.tools?.(run("CONVERSATION")) ?? {})).toEqual(["informative_search"]);
  expect(Object.keys(await capability.tools?.(run("WORK")) ?? {})).toEqual(["informative_search"]);
  expect(await capability.tools?.(run("COMPOSITION"))).toEqual({});
});

it("does not start without a Tavily key, or with a count over the free one", () =>
{
  expect(() => webSearch(host({}))).toThrow("TAVILY_API_KEY");
  expect(() => webSearch(host({ TAVILY_API_KEY: "controlled-key", TAVILY_MONTHLY_CAP: "1001" }))).toThrow();
});
