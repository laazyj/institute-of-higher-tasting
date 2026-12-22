import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { BOOTSTRAP, GITHUB } from "../src/config.js";
import { INFRA_DIR } from "./support.js";

// The deploy role trusts only this workflow on this branch and environment, so
// renaming the file, the branch or the environment must fail here rather than
// at the first deploy.
describe("the deploy workflow the role trusts", () => {
  const workflow = readFileSync(resolve(INFRA_DIR, "..", GITHUB.workflow), "utf8");

  it("runs on pushes to the trusted branch", () => {
    expect(workflow).toMatch(
      new RegExp(`^on:\\n  push:\\n    branches: \\[${GITHUB.branch}\\]\\n`, "m"),
    );
  });

  it("deploys from the trusted environment", () => {
    expect(workflow).toMatch(new RegExp(`^    environment: ${GITHUB.environment}$`, "m"));
  });
});

// The CLI reads the toolkit stack name from cdk.json, for bootstrap and deploy
// alike; the site deploy role may read only that stack.
it("names this app's toolkit stack for the CDK CLI", () => {
  const cdkJson = JSON.parse(readFileSync(resolve(INFRA_DIR, "cdk.json"), "utf8")) as {
    toolkitStackName?: string;
  };
  expect(cdkJson.toolkitStackName).toBe(BOOTSTRAP.toolkitStackName);
});
