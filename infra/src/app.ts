import { App } from "aws-cdk-lib";
import { HostedZone } from "aws-cdk-lib/aws-route53";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";

import { createStackBuilder, tagPolicy, templateTextPolicy } from "@composurecdk/cloudformation";
import { alarmActionsPolicy } from "@composurecdk/cloudwatch";
import { ref } from "@composurecdk/core";
import { githubActions } from "@composurecdk/iam";
import type { TopicBuilderResult } from "@composurecdk/sns";

import { ciSystem } from "./ci.js";
import { DOMAIN, GITHUB, REGION, loadSettings } from "./config.js";
import { siteSystem } from "./site.js";

export const SITE_STACK = "InstituteOfHigherTastingSite";
export const CI_STACK = "InstituteOfHigherTastingCi";

/**
 * Builds every stack into `app` from its context, without synthesizing it, so
 * tests drive the same wiring the CLI deploys.
 *
 * @param processEnv - the process environment; only `CDK_DEFAULT_ACCOUNT` is read
 * @param baseDir - the infra package directory, which `siteDir` is relative to
 */
export function buildApp(app: App, processEnv: NodeJS.ProcessEnv, baseDir: string): App {
  const settings = loadSettings((key) => app.node.tryGetContext(key), processEnv, baseDir);
  templateTextPolicy(app);
  tagPolicy(app);
  // Every alarm in the app notifies the site's alerts topic (ALARM-3). All stacks share one region.
  alarmActionsPolicy(app, {
    defaults: { alarmActions: ref("alerts", (r: TopicBuilderResult) => [new SnsAction(r.topic)]) },
  });

  const env = { account: settings.account, region: REGION };
  const stack = (description: string) =>
    createStackBuilder()
      .env(env)
      .description(description)
      .terminationProtection(true)
      .tag("project", GITHUB.repo);

  const { stack: siteStack } = stack(
    `${DOMAIN.domainName}: static site on S3 and CloudFront`,
  ).build(app, SITE_STACK);
  siteSystem({
    siteDir: settings.siteDir,
    alertEmail: settings.alertEmail,
    domainName: DOMAIN.domainName,
    zone: HostedZone.fromHostedZoneAttributes(siteStack, "Zone", {
      hostedZoneId: settings.hostedZoneId,
      zoneName: DOMAIN.hostedZoneName,
    }),
  }).build(siteStack, "Site");

  const { stack: ciStack } = stack(
    `GitHub Actions deploy role for ${GITHUB.owner}/${GITHUB.repo}`,
  ).build(app, CI_STACK);
  ciSystem({
    github: GITHUB,
    regions: [REGION],
    provider: githubActions.importProvider(ciStack, "GithubOidcProvider"),
  }).build(ciStack, "Ci");

  return app;
}
