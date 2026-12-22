import {
  type App,
  CfnParameter,
  CliCredentialsStackSynthesizer,
  DefaultStackSynthesizer,
} from "aws-cdk-lib";
import { HostedZone } from "aws-cdk-lib/aws-route53";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";

import { createStackBuilder, tagPolicy, templateTextPolicy } from "@composurecdk/cloudformation";
import { alarmActionsPolicy } from "@composurecdk/cloudwatch";
import { ref } from "@composurecdk/core";
import { githubActions, permissionsBoundaryPolicy } from "@composurecdk/iam";
import type { TopicBuilderResult } from "@composurecdk/sns";

import { ciSystem } from "./ci.js";
import { BOOTSTRAP, SITE_DEPLOY_ROLE_ARN, DOMAIN, GITHUB, REGION, loadSettings } from "./config.js";
import { siteSystem } from "./site.js";

export const SITE_STACK = "InstituteOfHigherTastingSite";
export const CI_STACK = "InstituteOfHigherTastingCi";
/** The prefix `@composurecdk/cloudwatch` gives the site stack's alarm names. */
export const SITE_ALARM_PREFIX = "institute-of-higher-tasting-site/";
/** The site stack's deploy-time parameters: `cdk deploy --parameters <name>=<value>`. */
export const SITE_PARAMETERS = { hostedZoneId: "HostedZoneId", alertEmail: "AlertEmail" } as const;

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

  const stack = (description: string, account?: string) =>
    createStackBuilder()
      .env({ account, region: REGION })
      .description(description)
      .terminationProtection(true)
      .tag("project", GITHUB.repo);

  // Deviates from LAYER-4 on purpose: account-agnostic, so it synthesizes
  // without credentials and its template, a public CI artifact, holds no
  // account data. The deploy role can only reach its own account, and
  // the zone and alert address arrive as parameters at deploy time.
  const { stack: siteStack } = stack(`${DOMAIN.domainName}: static site on S3 and CloudFront`)
    .synthesizer(
      new DefaultStackSynthesizer({
        qualifier: BOOTSTRAP.qualifier,
        deployRoleArn: SITE_DEPLOY_ROLE_ARN,
      }),
    )
    .build(app, SITE_STACK);
  // Every role the site creates carries the boundary the execution policy demands.
  permissionsBoundaryPolicy(siteStack, { name: BOOTSTRAP.boundaryPolicyName });
  const hostedZoneId = new CfnParameter(siteStack, SITE_PARAMETERS.hostedZoneId, {
    type: "AWS::Route53::HostedZone::Id",
    description: `The ${DOMAIN.hostedZoneName} public hosted zone`,
  });
  const alertEmail = new CfnParameter(siteStack, SITE_PARAMETERS.alertEmail, {
    type: "String",
    noEcho: true,
    allowedPattern: "[^\\s@]+@[^\\s@]+\\.[^\\s@]+",
    description: "Where alarm notifications are emailed",
  });
  siteSystem({
    siteDir: settings.siteDir,
    alertEmail: alertEmail.valueAsString,
    domainName: DOMAIN.domainName,
    zone: HostedZone.fromHostedZoneAttributes(siteStack, "Zone", {
      hostedZoneId: hostedZoneId.valueAsString,
      zoneName: DOMAIN.hostedZoneName,
    }),
  }).build(siteStack, "Site");

  // Deployed from a workstation with the owner's own credentials, before this
  // app's CDK bootstrap exists, since it holds that bootstrap's execution policy.
  const { stack: ciStack } = stack(
    `Deploy role and permissions for ${GITHUB.owner}/${GITHUB.repo}`,
    settings.account,
  )
    .synthesizer(new CliCredentialsStackSynthesizer())
    .build(app, CI_STACK);
  ciSystem({
    github: GITHUB,
    regions: [REGION],
    provider: githubActions.importProvider(ciStack, "GithubOidcProvider"),
    deployScope: {
      bootstrap: BOOTSTRAP,
      stackName: SITE_STACK,
      region: REGION,
      domainName: DOMAIN.domainName,
      alarmNamePrefix: SITE_ALARM_PREFIX,
    },
  }).build(ciStack, "Ci");

  return app;
}
