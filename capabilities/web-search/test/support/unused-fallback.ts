import type { WebAnalysisProfile, WebAnalysisProfiles } from "../../src/web-analysis.ts";

/**
 * A web analysis model pair for a test that fakes only the primary: the fallback always fails, so a failing primary
 * still fails the call as it did, and a working primary is called exactly as before.
 */
export function withUnusedFallback(primary: WebAnalysisProfile): WebAnalysisProfiles
{
  return [primary, {
    model: { doStream: () => Promise.reject(new Error("This test serves no fallback")) },
    providerOptions: {},
  }];
}
