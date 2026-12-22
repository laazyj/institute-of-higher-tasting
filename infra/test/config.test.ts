import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { loadSettings } from "../src/config.js";
import { BASE_CONTEXT, INFRA_DIR, TEST_ACCOUNT, TEST_ZONE_ID } from "./support.js";

const load = (context: Record<string, unknown>, env: NodeJS.ProcessEnv = {}) =>
  loadSettings((key) => context[key], env, INFRA_DIR);

describe("loadSettings", () => {
  it("reads every setting from context", () => {
    expect(load(BASE_CONTEXT)).toEqual({
      account: TEST_ACCOUNT,
      siteDir: resolve(INFRA_DIR, "test/fixtures/site"),
      hostedZoneId: TEST_ZONE_ID,
      alertEmail: "alerts@example.invalid",
    });
  });

  it("treats the alert email as optional", () => {
    const { alertEmail: _, ...context } = BASE_CONTEXT;
    expect(load(context).alertEmail).toBeUndefined();
  });

  it("synthesizes environment-agnostic when neither account nor credentials are given", () => {
    const { account: _, ...context } = BASE_CONTEXT;
    expect(load(context).account).toBeUndefined();
  });

  it("accepts credentials for the named account", () => {
    expect(load(BASE_CONTEXT, { CDK_DEFAULT_ACCOUNT: TEST_ACCOUNT }).account).toBe(TEST_ACCOUNT);
  });

  it.each<[string, Record<string, unknown>, NodeJS.ProcessEnv, RegExp]>([
    [
      "credentials without a named account",
      { ...BASE_CONTEXT, account: undefined },
      { CDK_DEFAULT_ACCOUNT: TEST_ACCOUNT },
      /name the target account/,
    ],
    [
      "credentials for another account",
      BASE_CONTEXT,
      { CDK_DEFAULT_ACCOUNT: "222222222222" },
      /does not match/,
    ],
    ["a malformed account", { ...BASE_CONTEXT, account: "1234" }, {}, /12-digit/],
    ["no hosted zone", { ...BASE_CONTEXT, hostedZoneId: undefined }, {}, /hostedZoneId/],
    ["a malformed hosted zone id", { ...BASE_CONTEXT, hostedZoneId: "zone" }, {}, /hosted zone id/],
    ["a missing site build", { ...BASE_CONTEXT, siteDir: "no/such/dir" }, {}, /Build the site/],
    ["a site build without index.html", { ...BASE_CONTEXT, siteDir: "test" }, {}, /no index.html/],
    ["a malformed alert email", { ...BASE_CONTEXT, alertEmail: "nobody" }, {}, /email address/],
    ["a non-string value", { ...BASE_CONTEXT, hostedZoneId: 42 }, {}, /must be a string/],
  ])("rejects %s", (_, context, env, message) => {
    expect(() => load(context, env)).toThrow(message);
  });
});
