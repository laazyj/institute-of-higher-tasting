import { type App, Stack } from "aws-cdk-lib";
import { Annotations, Match, Template } from "aws-cdk-lib/assertions";
import { beforeAll, describe, expect, it } from "vitest";

import { constraints } from "@composurecdk/cloudformation";

import { CI_STACK, SITE_STACK } from "../src/app.js";
import { CONTENT_SECURITY_POLICY, PERMISSIONS_POLICY, SITE_CACHE_CONTROL } from "../src/site.js";
import { BASE_CONTEXT, TEST_ACCOUNT, TEST_ZONE_ID, testApp } from "./support.js";

const STACKS = [SITE_STACK, CI_STACK] as const;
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

describe("the app", () => {
  let app: App;
  let templates: Record<StackName, Template>;

  beforeAll(() => {
    app = testApp();
    templates = {
      [SITE_STACK]: Template.fromStack(stackOf(app, SITE_STACK)),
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

  it.each(STACKS)(
    "%s is deployed to us-east-1 in the named account with termination protection",
    (name) => {
      const stack = stackOf(app, name);
      expect([stack.account, stack.region, stack.terminationProtection]).toEqual([
        TEST_ACCOUNT,
        "us-east-1",
        true,
      ]);
    },
  );

  // templateTextPolicy checks only known free-text fields; this sweeps every string.
  it.each(STACKS)("%s template is pure ASCII", (name) => {
    expect(() => {
      constraints.validate.templateText(JSON.stringify(templates[name].toJSON()), name);
    }).not.toThrow();
  });

  describe("site", () => {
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
            { DomainName: "institute.jasonduffett.net", HostedZoneId: TEST_ZONE_ID },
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
        ["A", "institute.jasonduffett.net.", TEST_ZONE_ID],
        ["AAAA", "institute.jasonduffett.net.", TEST_ZONE_ID],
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
        expect.objectContaining({ Protocol: "email", Endpoint: BASE_CONTEXT.alertEmail }),
      );
    });

    it("has no alert subscription when no alert address is given", () => {
      const { alertEmail: _, ...context } = BASE_CONTEXT;
      const noEmail = Template.fromStack(stackOf(testApp(context), SITE_STACK));
      noEmail.resourceCountIs("AWS::SNS::Subscription", 0);
      noEmail.resourceCountIs("AWS::SNS::Topic", 1);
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
      `arn:aws:iam::${TEST_ACCOUNT}:role/cdk-hnb659fds-${kind}-role-${TEST_ACCOUNT}-us-east-1`;

    it("trusts only the production environment of this repository, pinned by id", () => {
      expect(only(templates[CI_STACK], "AWS::IAM::Role").AssumeRolePolicyDocument).toEqual({
        Statement: [
          {
            ...TRUST,
            Principal: {
              Federated: `arn:aws:iam::${TEST_ACCOUNT}:oidc-provider/token.actions.githubusercontent.com`,
            },
          },
        ],
        Version: "2012-10-17",
      });
      templates[CI_STACK].resourceCountIs("AWS::IAM::OIDCProvider", 0);
    });

    it("can only assume CDK's deploy and file-publishing roles in this account and region", () => {
      expect(only(templates[CI_STACK], "AWS::IAM::Policy").PolicyDocument).toEqual({
        Statement: [
          {
            Action: "sts:AssumeRole",
            Effect: "Allow",
            Resource: [bootstrapRole("deploy"), bootstrapRole("file-publishing")],
          },
        ],
        Version: "2012-10-17",
      });
    });
  });
});
