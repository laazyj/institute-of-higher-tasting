import { type App, DefaultStackSynthesizer, Stack } from "aws-cdk-lib";
import { Annotations, Match, Template } from "aws-cdk-lib/assertions";
import { beforeAll, describe, expect, it } from "vitest";

import { constraints } from "@composurecdk/cloudformation";

import {
  CI_STACK,
  DNS_STACK,
  DNS_ZONE_LOGICAL_ID,
  SITE_ALARM_PREFIX,
  SITE_PARAMETERS,
  SITE_STACK,
} from "../src/app.js";
import { BOOTSTRAP, DOMAIN, PROJECT_TAG, SITE_DEPLOY_ROLE_ARN } from "../src/config.js";
import { CONTENT_SECURITY_POLICY, PERMISSIONS_POLICY, SITE_CACHE_CONTROL } from "../src/site.js";
import { TEST_ACCOUNT, testApp } from "./support.js";

const STACKS = [SITE_STACK, DNS_STACK, CI_STACK] as const;
type StackName = (typeof STACKS)[number];

const stackOf = (app: App, name: StackName) => Stack.of(app.node.findChild(name));

/** The properties of every resource of `type`. */
const all = (template: Template, type: string) =>
  Object.values(template.findResources(type)).map(
    (r) => (r as { Properties: Record<string, unknown> }).Properties,
  );

/** The properties of the one resource of `type` (TEST-3). */
function only(template: Template, type: string): Record<string, unknown> {
  const found = all(template, type);
  expect(found, type).toHaveLength(1);
  return found[0];
}

/** An ARN in the stack's own account, as CDK renders it. */
const accountArn = (service: string, resource: string, region = "") => ({
  "Fn::Join": [
    "",
    [
      "arn:",
      { Ref: "AWS::Partition" },
      `:${service}:${region}:`,
      { Ref: "AWS::AccountId" },
      `:${resource}`,
    ],
  ],
});

describe("the app", () => {
  let app: App;
  let templates: Record<StackName, Template>;

  beforeAll(() => {
    app = testApp();
    templates = {
      [SITE_STACK]: Template.fromStack(stackOf(app, SITE_STACK)),
      [DNS_STACK]: Template.fromStack(stackOf(app, DNS_STACK)),
      [CI_STACK]: Template.fromStack(stackOf(app, CI_STACK)),
    };
  });

  // PATH-2: one file per stack, so a change shows as a reviewable template diff.
  it.each(STACKS)("%s matches its snapshot", async (name) => {
    await expect(templates[name].toJSON()).toMatchFileSnapshot(`./__snapshots__/${name}.snap`);
  });

  it.each(STACKS)("%s synthesizes without warnings or errors", (name) => {
    const annotations = Annotations.fromStack(stackOf(app, name));
    expect(annotations.findWarning("*", Match.anyValue())).toEqual([]);
    expect(annotations.findError("*", Match.anyValue())).toEqual([]);
  });

  it.each(STACKS)("%s is deployed to us-east-1 with termination protection", (name) => {
    const stack = stackOf(app, name);
    expect([stack.region, stack.terminationProtection]).toEqual(["us-east-1", true]);
  });

  // CloudFormation cuts long stack names short in the names it generates (a
  // role got 25 characters), and the execution policy matches `<stack>-*`.
  it("keeps the site stack's name short enough to survive in generated names", () => {
    expect(SITE_STACK.length).toBeLessThanOrEqual(20);
  });

  it("deploys the DNS and CI stacks to the named account", () => {
    expect(([DNS_STACK, CI_STACK] as const).map((name) => stackOf(app, name).account)).toEqual([
      TEST_ACCOUNT,
      TEST_ACCOUNT,
    ]);
  });

  // The parent domain is in another account, which delegates this zone to it.
  it("hosts the site's own zone and exports its id for the other stacks", () => {
    expect(templates[DNS_STACK].findResources("AWS::Route53::HostedZone")).toEqual({
      [DNS_ZONE_LOGICAL_ID]: {
        Type: "AWS::Route53::HostedZone",
        Properties: expect.objectContaining({ Name: "institute.jasonduffett.net." }) as unknown,
        DeletionPolicy: "Retain",
        UpdateReplacePolicy: "Retain",
      },
    });
    expect(templates[DNS_STACK].toJSON()).toMatchObject({
      Outputs: {
        NameServers: {},
        HostedZoneId: { Export: { Name: DOMAIN.zoneIdExport } },
      },
    });
  });

  // The site template is built in CI without credentials and kept as an artifact
  // of a public repository, so it must not depend on the account.
  it("keeps account data out of the site template", () => {
    const text = JSON.stringify(templates[SITE_STACK].toJSON());
    expect(text).not.toContain(TEST_ACCOUNT);
    expect(templates[SITE_STACK].toJSON()).toMatchObject({
      Parameters: {
        [SITE_PARAMETERS.alertEmail]: { Type: "String", NoEcho: true },
      },
    });
  });

  // templateTextPolicy checks only known free-text fields; this sweeps every string.
  it.each(STACKS)("%s template is pure ASCII", (name) => {
    expect(() => {
      constraints.validate.templateText(JSON.stringify(templates[name].toJSON()), name);
    }).not.toThrow();
  });

  describe("site", () => {
    const ZONE = { "Fn::ImportValue": DOMAIN.zoneIdExport };
    let site: Template;
    beforeAll(() => {
      site = templates[SITE_STACK];
    });

    it("keeps every bucket private, encrypted and TLS-only", () => {
      const buckets = all(site, "AWS::S3::Bucket");
      expect(buckets.length).toBeGreaterThan(0); // TEST-8
      for (const bucket of buckets) {
        expect(bucket.PublicAccessBlockConfiguration).toEqual({
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        });
        expect(bucket.BucketEncryption).toEqual({
          ServerSideEncryptionConfiguration: [
            { ServerSideEncryptionByDefault: { SSEAlgorithm: "AES256" } },
          ],
        });
      }
      const statements = all(site, "AWS::S3::BucketPolicy").map(
        (p) =>
          (p.PolicyDocument as { Statement: { Effect: string; Principal?: unknown }[] }).Statement,
      );
      expect(statements).toHaveLength(buckets.length);
      for (const statement of statements) {
        expect(statement).toContainEqual(
          expect.objectContaining({
            Effect: "Deny",
            Condition: { Bool: { "aws:SecureTransport": "false" } },
          }),
        );
        // Nothing is granted to everyone.
        for (const { Effect, Principal } of statement.filter((s) => s.Effect === "Allow")) {
          expect([Effect, Principal]).not.toContainEqual("*");
          expect(Principal).not.toEqual({ AWS: "*" });
        }
      }
    });

    it("serves the site bucket only to this distribution through origin access control", () => {
      expect(only(site, "AWS::CloudFront::OriginAccessControl")).toEqual({
        OriginAccessControlConfig: {
          Name: expect.any(String) as string,
          OriginAccessControlOriginType: "s3",
          SigningBehavior: "always",
          SigningProtocol: "sigv4",
        },
      });
      site.hasResourceProperties("AWS::S3::BucketPolicy", {
        PolicyDocument: {
          Statement: Match.arrayWith([
            {
              Action: ["s3:GetObject", "s3:ListBucket"],
              Condition: {
                StringEquals: {
                  "AWS:SourceArn": {
                    "Fn::Join": [
                      "",
                      [
                        "arn:",
                        { Ref: "AWS::Partition" },
                        ":cloudfront::",
                        { Ref: "AWS::AccountId" },
                        ":distribution/",
                        { Ref: Match.stringLikeRegexp("^Sitecdn") },
                      ],
                    ],
                  },
                },
              },
              Effect: "Allow",
              Principal: { Service: "cloudfront.amazonaws.com" },
              Resource: Match.anyValue(),
            },
          ]),
        },
      });
    });

    it("serves the custom domain over HTTPS only, with a TLS 1.2+ certificate", () => {
      const { DistributionConfig: config } = only(site, "AWS::CloudFront::Distribution") as {
        DistributionConfig: Record<string, unknown> & {
          DefaultCacheBehavior: Record<string, unknown>;
        };
      };
      expect(config.Aliases).toEqual(["institute.jasonduffett.net"]);
      expect(config.ViewerCertificate).toEqual({
        AcmCertificateArn: { Ref: expect.stringMatching(/^Sitecert/) as string },
        MinimumProtocolVersion: "TLSv1.2_2021",
        SslSupportMethod: "sni-only",
      });
      expect(config.DefaultCacheBehavior.ViewerProtocolPolicy).toBe("redirect-to-https");
      expect(config.DefaultRootObject).toBe("index.html");
      expect(only(site, "AWS::CertificateManager::Certificate")).toEqual(
        expect.objectContaining({
          DomainName: "institute.jasonduffett.net",
          ValidationMethod: "DNS",
          DomainValidationOptions: [
            { DomainName: "institute.jasonduffett.net", HostedZoneId: ZONE },
          ],
        }),
      );
    });

    it("sends the strict security headers on every response", () => {
      const { ResponseHeadersPolicyConfig: config } = only(
        site,
        "AWS::CloudFront::ResponseHeadersPolicy",
      ) as {
        ResponseHeadersPolicyConfig: Record<string, unknown>;
      };
      expect(config.SecurityHeadersConfig).toEqual({
        ContentSecurityPolicy: { ContentSecurityPolicy: CONTENT_SECURITY_POLICY, Override: true },
        ContentTypeOptions: { Override: true },
        FrameOptions: { FrameOption: "DENY", Override: true },
        ReferrerPolicy: { ReferrerPolicy: "no-referrer", Override: true },
        StrictTransportSecurity: {
          AccessControlMaxAgeSec: 31536000,
          IncludeSubdomains: false,
          Override: true,
        },
      });
      expect(config.CustomHeadersConfig).toEqual({
        Items: [
          { Header: "Permissions-Policy", Value: PERMISSIONS_POLICY, Override: true },
          { Header: "Cross-Origin-Opener-Policy", Value: "same-origin", Override: true },
          { Header: "Cross-Origin-Resource-Policy", Value: "same-origin", Override: true },
        ],
      });
      // Default to nothing: every source the page may load from is named.
      expect(CONTENT_SECURITY_POLICY).toMatch(/^default-src 'none';/);
      expect(CONTENT_SECURITY_POLICY).not.toMatch(/unsafe-|\*|https?:/);
    });

    it("points the domain at the distribution with A and AAAA aliases in the given zone", () => {
      expect(
        all(site, "AWS::Route53::RecordSet")
          .map((r) => [r.Type, r.Name, r.HostedZoneId])
          .sort(),
      ).toEqual([
        ["A", "institute.jasonduffett.net.", ZONE],
        ["AAAA", "institute.jasonduffett.net.", ZONE],
      ]);
    });

    it("uploads the built site with revalidating cache headers and invalidates the edge", () => {
      expect(only(site, "Custom::CDKBucketDeployment")).toEqual(
        expect.objectContaining({
          Prune: true,
          SystemMetadata: { "cache-control": SITE_CACHE_CONTROL },
          DistributionPaths: ["/*"],
        }),
      );
    });

    it("routes every alarm to the alerts topic, which emails the alert address", () => {
      const alarms = all(site, "AWS::CloudWatch::Alarm");
      expect(alarms.length).toBeGreaterThan(0); // TEST-8
      for (const alarm of alarms) {
        expect(alarm.AlarmActions).toEqual([
          { Ref: expect.stringMatching(/^Sitealerts/) as string },
        ]);
      }
      expect(only(site, "AWS::SNS::Subscription")).toEqual(
        expect.objectContaining({
          Protocol: "email",
          Endpoint: { Ref: SITE_PARAMETERS.alertEmail },
        }),
      );
    });
  });

  describe("CI deploy role", () => {
    const TRUST = {
      Action: "sts:AssumeRoleWithWebIdentity",
      Condition: {
        StringEquals: {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:repository_owner_id": "762145",
          "token.actions.githubusercontent.com:repository_id": "1505928484",
          "token.actions.githubusercontent.com:ref": "refs/heads/main",
          "token.actions.githubusercontent.com:job_workflow_ref":
            "laazyj/institute-of-higher-tasting/.github/workflows/deploy.yml@refs/heads/main",
        },
        StringLike: {
          "token.actions.githubusercontent.com:sub": [
            "repo:laazyj/institute-of-higher-tasting:environment:production",
            "repo:*@762145/*@1505928484:environment:production",
          ],
        },
      },
      Effect: "Allow",
    };
    const bootstrapRole = (kind: string) =>
      `arn:aws:iam::${TEST_ACCOUNT}:role/cdk-${BOOTSTRAP.qualifier}-${kind}-role-${TEST_ACCOUNT}-us-east-1`;
    const roles = () => all(templates[CI_STACK], "AWS::IAM::Role");
    const githubRole = () => roles().find((r) => r.RoleName === undefined);
    const siteDeployRole = () => roles().find((r) => r.RoleName === BOOTSTRAP.deployRoleName);
    const statementsOf = (role: Record<string, unknown> | undefined) =>
      (role?.Policies as { PolicyDocument: { Statement: unknown[] } }[]).flatMap(
        (p) => p.PolicyDocument.Statement,
      );

    it("trusts only the deploy workflow on main, in the production environment of this repository", () => {
      expect(roles()).toHaveLength(2);
      expect(githubRole()?.AssumeRolePolicyDocument).toEqual({
        Statement: [
          {
            ...TRUST,
            Principal: { Federated: { Ref: expect.stringMatching(/^CioidcProvider/) as string } },
          },
        ],
        Version: "2012-10-17",
      });
      // This account holds no other app, so the CI stack owns its one GitHub provider.
      expect(only(templates[CI_STACK], "AWS::IAM::OIDCProvider")).toMatchObject({
        Url: "https://token.actions.githubusercontent.com",
        ClientIdList: ["sts.amazonaws.com"],
      });
    });

    it("can only assume CDK's file-publishing role, and is trusted by the site deploy role", () => {
      expect(githubRole()?.Policies).toBeUndefined();
      expect(only(templates[CI_STACK], "AWS::IAM::Policy").PolicyDocument).toEqual({
        Statement: [
          {
            Action: "sts:AssumeRole",
            Effect: "Allow",
            Resource: bootstrapRole("file-publishing"),
          },
        ],
        Version: "2012-10-17",
      });
    });

    it("deploys the site stack through its own deploy role, not the bootstrap's", () => {
      expect(siteDeployRole()?.AssumeRolePolicyDocument).toEqual({
        Statement: [
          {
            Action: "sts:AssumeRole",
            Effect: "Allow",
            Principal: { AWS: { "Fn::GetAtt": [expect.stringMatching(/deployRole/), "Arn"] } },
          },
        ],
        Version: "2012-10-17",
      });
      const cloudformation = (resource: string) =>
        accountArn("cloudformation", resource, "us-east-1");
      expect(statementsOf(siteDeployRole())).toEqual([
        {
          Action: [
            "cloudformation:ContinueUpdateRollback",
            "cloudformation:CreateChangeSet",
            "cloudformation:DeleteChangeSet",
            "cloudformation:DescribeChangeSet",
            "cloudformation:DescribeStackEvents",
            "cloudformation:DescribeStacks",
            "cloudformation:ExecuteChangeSet",
            "cloudformation:GetTemplate",
            "cloudformation:GetTemplateSummary",
            "cloudformation:RollbackStack",
            "cloudformation:UpdateTerminationProtection",
          ],
          Effect: "Allow",
          Resource: [
            cloudformation("changeSet/cdk-deploy-change-set/*"),
            cloudformation(`stack/${SITE_STACK}/*`),
          ],
        },
        {
          Action: "cloudformation:DescribeStacks",
          Effect: "Allow",
          Resource: cloudformation(`stack/${BOOTSTRAP.toolkitStackName}/*`),
        },
        {
          Action: "iam:PassRole",
          Effect: "Allow",
          Resource: {
            "Fn::Join": [
              "",
              [
                "arn:",
                { Ref: "AWS::Partition" },
                ":iam::",
                { Ref: "AWS::AccountId" },
                `:role/cdk-${BOOTSTRAP.qualifier}-cfn-exec-role-`,
                { Ref: "AWS::AccountId" },
                "-us-east-1",
              ],
            ],
          },
        },
        expect.objectContaining({ Action: ["ssm:GetParameter", "ssm:GetParameters"] }),
        expect.objectContaining({ Action: ["s3:GetBucket*", "s3:GetObject*", "s3:List*"] }),
        { Action: "sts:GetCallerIdentity", Effect: "Allow", Resource: "*" },
      ]);
    });

    it("points the site stack's CLI at that role", () => {
      const { synthesizer } = stackOf(app, SITE_STACK);
      if (!(synthesizer instanceof DefaultStackSynthesizer))
        throw new Error("not a default synthesizer");
      expect(synthesizer.deployRoleArn).toBe(SITE_DEPLOY_ROLE_ARN);
      expect(SITE_DEPLOY_ROLE_ARN).toMatch(new RegExp(`:role/${BOOTSTRAP.deployRoleName}$`));
    });
  });
  describe("deploy permissions", () => {
    const iamArn = (resource: string) => accountArn("iam", resource);
    const BOUNDARY = iamArn(`policy/${BOOTSTRAP.boundaryPolicyName}`);
    const SITE_ROLES = iamArn(`role/${SITE_STACK}-*`);
    let execution: {
      Effect: string;
      Action: string | string[];
      Resource: unknown;
      Condition?: unknown;
    }[];
    beforeAll(() => {
      const policies = all(templates[CI_STACK], "AWS::IAM::ManagedPolicy");
      const policy = policies.find((p) => p.ManagedPolicyName === BOOTSTRAP.executionPolicyName);
      execution = (policy?.PolicyDocument as { Statement: typeof execution }).Statement;
    });

    const actionsOf = (statement: (typeof execution)[number]) =>
      ([] as string[]).concat(statement.Action);

    it("never grants a whole service, or IAM beyond the site's own roles", () => {
      const actions = execution.flatMap(actionsOf);
      expect(actions.length).toBeGreaterThan(0);
      expect(actions.filter((a) => a === "*" || (a.endsWith(":*") && a !== "s3:*"))).toEqual([]);
      const iam = execution.filter((s) => actionsOf(s).some((a) => a.startsWith("iam:")));
      expect(iam.length).toBeGreaterThan(0);
      for (const statement of iam) expect(statement.Resource).toEqual(SITE_ROLES);
    });

    it("lets CloudFormation create or widen a role only with the boundary attached", () => {
      expect(execution.filter((s) => actionsOf(s).includes("iam:CreateRole"))).toEqual([
        {
          Effect: "Allow",
          Action: [
            "iam:AttachRolePolicy",
            "iam:CreateRole",
            "iam:PutRolePermissionsBoundary",
            "iam:PutRolePolicy",
          ],
          Resource: SITE_ROLES,
          Condition: { StringEquals: { "iam:PermissionsBoundary": BOUNDARY } },
        },
      ]);
    });

    it("lets CloudFormation reach only CloudFront distributions with the project tag", () => {
      const distributions = execution.filter((s) =>
        JSON.stringify(s.Resource).includes(":distribution/"),
      );
      const tag = PROJECT_TAG.key;
      expect(distributions).toEqual([
        {
          Effect: "Allow",
          Action: "cloudfront:CreateDistribution",
          Resource: expect.anything() as unknown,
          Condition: { StringEquals: { [`aws:RequestTag/${tag}`]: PROJECT_TAG.value } },
        },
        {
          Effect: "Allow",
          Action: [
            "cloudfront:AllowVendedLogDeliveryForResource",
            "cloudfront:DeleteDistribution",
            "cloudfront:GetDistribution",
            "cloudfront:GetDistributionConfig",
            "cloudfront:ListTagsForResource",
            "cloudfront:TagResource",
            "cloudfront:UntagResource",
            "cloudfront:UpdateDistribution",
          ],
          Resource: expect.anything() as unknown,
          Condition: { StringEquals: { [`aws:ResourceTag/${tag}`]: PROJECT_TAG.value } },
        },
      ]);
    });

    it("lets CloudFormation change DNS only in the site's own zone", () => {
      expect(
        execution.filter((s) => actionsOf(s).includes("route53:ChangeResourceRecordSets")),
      ).toEqual([
        {
          Effect: "Allow",
          Action: [
            "route53:ChangeResourceRecordSets",
            "route53:GetHostedZone",
            "route53:ListResourceRecordSets",
          ],
          Resource: {
            "Fn::Join": [
              "",
              [
                "arn:",
                { Ref: "AWS::Partition" },
                ":route53:::hostedzone/",
                { "Fn::ImportValue": DOMAIN.zoneIdExport },
              ],
            ],
          },
        },
      ]);
    });

    it("gives every role in the site stack the boundary", () => {
      const roles = all(templates[SITE_STACK], "AWS::IAM::Role");
      expect(roles.length).toBeGreaterThan(0);
      for (const role of roles) {
        expect(role.PermissionsBoundary).toEqual({
          "Fn::Join": [
            "",
            ["arn:aws:iam::", { Ref: "AWS::AccountId" }, `:policy/${BOOTSTRAP.boundaryPolicyName}`],
          ],
        });
      }
    });

    // The execution policy scopes by the names CloudFormation generates, which start with the stack name.
    it.each([
      ["AWS::S3::Bucket", "BucketName"],
      ["AWS::IAM::Role", "RoleName"],
      ["AWS::Lambda::Function", "FunctionName"],
      ["AWS::Logs::LogGroup", "LogGroupName"],
      ["AWS::SNS::Topic", "TopicName"],
    ])("leaves every %s name to CloudFormation", (type, nameProperty) => {
      const resources = all(templates[SITE_STACK], type);
      expect(resources.length).toBeGreaterThan(0);
      for (const resource of resources) expect(resource[nameProperty]).toBeUndefined();
    });

    it("names every site alarm under the prefix the execution policy allows", () => {
      const names = all(templates[SITE_STACK], "AWS::CloudWatch::Alarm").map((a) => a.AlarmName);
      expect(names.length).toBeGreaterThan(0);
      for (const name of names) expect(name).toMatch(new RegExp(`^${SITE_ALARM_PREFIX}`));
    });

    it.each([DNS_STACK, CI_STACK] as const)(
      "deploys %s with the caller's own credentials, needing no bootstrap",
      (name) => {
        const json = templates[name].toJSON() as { Parameters?: unknown; Rules?: unknown };
        expect([json.Parameters, json.Rules]).toEqual([undefined, undefined]);
      },
    );
  });
});
