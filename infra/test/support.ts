import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { App } from "aws-cdk-lib";

import { buildApp } from "../src/app.js";

export const INFRA_DIR = resolve(import.meta.dirname, "..");

/** The context the CLI reads from cdk.json, so tests synthesize with the same feature flags (TEST-1). */
const CDK_JSON_CONTEXT = (
  JSON.parse(readFileSync(resolve(INFRA_DIR, "cdk.json"), "utf8")) as {
    context: Record<string, unknown>;
  }
).context;

export const TEST_ACCOUNT = "111111111111";
export const TEST_ZONE_ID = "Z0000000000000EXAMPLE";

export const BASE_CONTEXT: Record<string, string> = {
  account: TEST_ACCOUNT,
  hostedZoneId: TEST_ZONE_ID,
  siteDir: "test/fixtures/site",
  alertEmail: "alerts@example.invalid",
};

/** Every test builds through here: pinned inputs, cdk.json context, no credentials in the environment. */
export function testApp(context: Record<string, string> = BASE_CONTEXT): App {
  const app = new App({ context: { ...CDK_JSON_CONTEXT, ...context } });
  return buildApp(app, {}, INFRA_DIR);
}
