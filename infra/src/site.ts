import { Duration } from "aws-cdk-lib";
import { AccessLevel, HeadersFrameOption, HeadersReferrerPolicy } from "aws-cdk-lib/aws-cloudfront";
import { S3BucketOrigin } from "aws-cdk-lib/aws-cloudfront-origins";
import type { IHostedZone } from "aws-cdk-lib/aws-route53";
import { CacheControl, Source } from "aws-cdk-lib/aws-s3-deployment";
import { EmailSubscription } from "aws-cdk-lib/aws-sns-subscriptions";

import { createCertificateBuilder, type CertificateBuilderResult } from "@composurecdk/acm";
import { outputs } from "@composurecdk/cloudformation";
import {
  createDistributionBuilder,
  type DistributionBuilderResult,
} from "@composurecdk/cloudfront";
import { compose, ref } from "@composurecdk/core";
import { cloudfrontAliasTarget } from "@composurecdk/route53";
import { ALIAS, zoneRecords } from "@composurecdk/route53/zone";
import {
  createBucketBuilder,
  createBucketDeploymentBuilder,
  type BucketBuilderResult,
} from "@composurecdk/s3";
import { createTopicBuilder } from "@composurecdk/sns";

/**
 * The page is fully static and same-origin: no third-party scripts, styles,
 * fonts or requests, and no inline script, style or style attributes. Loosen a
 * directive only for a named need.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "manifest-src 'self'",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

/** The game needs no device features; deny the powerful ones outright. */
export const PERMISSIONS_POLICY = [
  "accelerometer=()",
  "camera=()",
  "geolocation=()",
  "gyroscope=()",
  "magnetometer=()",
  "microphone=()",
  "payment=()",
  "usb=()",
].join(", ");

/**
 * Site files are not content-hashed, so browsers revalidate every time (a cheap
 * 304 by ETag) while the edge keeps them for a day. Each deploy invalidates the
 * edge, so a new version is live as soon as the deploy finishes.
 */
export const SITE_CACHE_CONTROL = "public, max-age=0, s-maxage=86400, must-revalidate";

interface SiteOptions {
  readonly siteDir: string;
  readonly alertEmail: string | undefined;
  /** The site's host name, a sub-domain of `zone`. */
  readonly domainName: string;
  /** The existing public hosted zone the site's records and certificate validation go in. */
  readonly zone: IHostedZone;
}

/** One alert topic for the site's alarms; its own delivery alarms have nowhere else to go. */
const alertsTopic = () =>
  createTopicBuilder().displayName("Institute of Higher Tasting alerts").recommendedAlarms(false);

const bucket = ref("site", (r: BucketBuilderResult) => r.bucket);
const distribution = ref("cdn", (r: DistributionBuilderResult) => r.distribution);

/**
 * A private, versioned S3 bucket served only through CloudFront (origin access
 * control), HTTPS-only with strict security headers, and the built site
 * uploaded on every deploy, at its own domain name: a certificate validated in
 * the zone, and A/AAAA aliases to the distribution.
 */
export function siteSystem({ siteDir, alertEmail, domainName, zone }: SiteOptions) {
  return compose(
    {
      alerts:
        alertEmail === undefined
          ? alertsTopic()
          : alertsTopic().addSubscription("email", new EmailSubscription(alertEmail)),

      site: createBucketBuilder(),

      cert: createCertificateBuilder().domainName(domainName).validationZone(zone),

      cdn: createDistributionBuilder()
        .comment("Institute of Higher Tasting")
        // LIST turns a missing file into a 404 rather than a 403.
        .origin(
          bucket.map((b) =>
            S3BucketOrigin.withOriginAccessControl(b, {
              originAccessLevels: [AccessLevel.READ, AccessLevel.LIST],
            }),
          ),
        )
        .domainNames([domainName])
        .certificate(ref("cert", (r: CertificateBuilderResult) => r.certificate))
        // OriginLatency is only published with CloudFront's paid additional metrics, which stay off.
        .recommendedAlarms({ originLatency: false })
        .responseHeaders((h) =>
          h
            .comment("Institute of Higher Tasting security headers")
            .securityHeadersBehavior({
              contentSecurityPolicy: {
                contentSecurityPolicy: CONTENT_SECURITY_POLICY,
                override: true,
              },
              strictTransportSecurity: {
                accessControlMaxAge: Duration.days(365),
                includeSubdomains: false,
                override: true,
              },
              frameOptions: { frameOption: HeadersFrameOption.DENY, override: true },
              referrerPolicy: { referrerPolicy: HeadersReferrerPolicy.NO_REFERRER, override: true },
              // Retired by browsers, and harmful where still honoured; CSP replaces it.
              xssProtection: false,
            })
            .customHeader("Permissions-Policy", PERMISSIONS_POLICY, true)
            .customHeader("Cross-Origin-Opener-Policy", "same-origin", true)
            .customHeader("Cross-Origin-Resource-Policy", "same-origin", true),
        ),

      records: zoneRecords([
        ALIAS(domainName, cloudfrontAliasTarget(distribution)),
        ALIAS(domainName, cloudfrontAliasTarget(distribution), { ipv6: true }),
      ]).zone(zone),

      deploy: createBucketDeploymentBuilder()
        .sources([Source.asset(siteDir)])
        .destinationBucket(bucket)
        .distribution(distribution)
        .cacheControl([CacheControl.fromString(SITE_CACHE_CONTROL)]),
    },
    {
      alerts: [],
      site: [],
      cert: [],
      cdn: ["site", "cert"],
      records: ["cdn"],
      deploy: ["site", "cdn"],
    },
  ).afterBuild(
    outputs({
      SiteUrl: {
        value: `https://${domainName}`,
        description: "Where the game is served.",
      },
      DistributionId: {
        value: distribution.map((d) => d.distributionId),
        description: "The CloudFront distribution.",
      },
    }),
  );
}
