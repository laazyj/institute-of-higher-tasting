import {
  type App,
  CfnParameter,
  type CfnResource,
  CliCredentialsStackSynthesizer,
  DefaultStackSynthesizer,
  Fn,
  RemovalPolicy,
} from "aws-cdk-lib";
import { HostedZone } from "aws-cdk-lib/aws-route53";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";

import { createStackBuilder, tagPolicy, templateTextPolicy } from "@composurecdk/cloudformation";
import { alarmActionsPolicy } from "@composurecdk/cloudwatch";
import { ref } from "@composurecdk/core";
import { permissionsBoundaryPolicy } from "@composurecdk/iam";
import type { TopicBuilderResult } from "@composurecdk/sns";

import { ciSystem } from "./ci.js";
import { dnsSystem } from "./dns.js";
import {
  BOOTSTRAP,
  SITE_DEPLOY_ROLE_ARN,
  DOMAIN,
  GITHUB,
  REGION,
  loadSettings,
  PROJECT_TAG,
} from "./config.js";
import { siteSystem } from "./site.js";

/**
 * Short on purpose. CloudFormation names the roles, functions and buckets it
 * generates `<stack>-<logical id>-<suffix>`, and cuts a long stack name short
 * to fit (a role got `InstituteOfHigherTastingS-…`), which would break the
 * execution policy's `<stack>-*` patterns. A test keeps it short.
 */
export const SITE_STACK = "InstituteSite";
export const CI_STACK = "InstituteOfHigherTastingCi";
export const DNS_STACK = "InstituteOfHigherTastingDns";
/** The hosted zone's pinned logical id in the DNS stack. */
export const DNS_ZONE_LOGICAL_ID = "HostedZone";
/** The prefix `@composurecdk/cloudwatch` gives the site stack's alarm names. */
export const SITE_ALARM_PREFIX = "institute-site/";
/** The site stack's deploy-time parameters: `cdk deploy --parameters <name>=<value>`. */
export const SITE_PARAMETERS = { alertEmail: "AlertEmail" } as const;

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
      .tag(PROJECT_TAG.key, PROJECT_TAG.value);

  // Deviates from LAYER-4 on purpose: account-agnostic, so it synthesizes
  // without credentials and its template, a public CI artifact, holds no
  // account data. The deploy role can only reach its own account, the zone id
  // is imported from the DNS stack, and the alert address is a parameter.
  // Deviates from LAYER-10 for the same reason: a ref can't reach an
  // account-agnostic stack, and would make the pipeline deploy the DNS stack.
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
  const alertEmail = new CfnParameter(siteStack, SITE_PARAMETERS.alertEmail, {
    type: "String",
    noEcho: true,
    allowedPattern: "[^\\s@]+@[^\\s@]+\\.[^\\s@]+",
    description: "Where alarm notifications are emailed",
  });
  const hostedZoneId = Fn.importValue(DOMAIN.zoneIdExport);
  siteSystem({
    siteDir: settings.siteDir,
    alertEmail: alertEmail.valueAsString,
    domainName: DOMAIN.domainName,
    zone: HostedZone.fromHostedZoneAttributes(siteStack, "Zone", {
      hostedZoneId,
      zoneName: DOMAIN.domainName,
    }),
  }).build(siteStack, "Site");

  // The DNS and CI stacks are deployed from a workstation with the owner's own
  // credentials, before this app's CDK bootstrap exists, since the CI stack
  // holds that bootstrap's execution policy.
  const { stack: dnsStack } = stack(`${DOMAIN.domainName}: hosted zone`, settings.account)
    .synthesizer(new CliCredentialsStackSynthesizer())
    .build(app, DNS_STACK);
  const { zone } = dnsSystem(DOMAIN).build(dnsStack, "Dns");
  // PATH-3: the parent zone's NS record holds this zone's name
  // servers, so it must never be replaced or deleted. Pinned ahead of any move.
  zone.hostedZone.applyRemovalPolicy(RemovalPolicy.RETAIN);
  (zone.hostedZone.node.defaultChild as CfnResource).overrideLogicalId(DNS_ZONE_LOGICAL_ID);

  const { stack: ciStack } = stack(
    `Deploy role and permissions for ${GITHUB.owner}/${GITHUB.repo}`,
    settings.account,
  )
    .synthesizer(new CliCredentialsStackSynthesizer())
    .build(app, CI_STACK);
  ciStack.addStackDependency(dnsStack, "imports the hosted zone id");
  ciSystem({
    github: GITHUB,
    regions: [REGION],
    deployScope: {
      hostedZoneId,
      bootstrap: BOOTSTRAP,
      stackName: SITE_STACK,
      region: REGION,
      domainName: DOMAIN.domainName,
      alarmNamePrefix: SITE_ALARM_PREFIX,
      projectTag: PROJECT_TAG,
    },
  }).build(ciStack, "Ci");

  return app;
}
