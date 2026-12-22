import { existsSync } from "node:fs";
import { resolve } from "node:path";

/**
 * The only place that reads external input (LAYER-2). Everything below the app
 * layer takes these typed settings.
 */

/** Every stack deploys here: CloudFront's certificate, metrics and v2 logs all live in us-east-1. */
export const REGION = "us-east-1";

/**
 * This app has a CDK bootstrap of its own, under this qualifier, so that its
 * CloudFormation execution policy can be narrowed to the site without touching
 * other CDK apps in the account.
 */
export const BOOTSTRAP = {
  qualifier: "ihtasting",
  executionPolicyName: "InstituteOfHigherTastingCdkExecution",
  boundaryPolicyName: "InstituteOfHigherTastingBoundary",
} as const;

/** The public GitHub repository allowed to deploy. Ids pin it against a name being re-registered. */
export const GITHUB = {
  owner: "laazyj",
  repo: "institute-of-higher-tasting",
  ownerId: "762145",
  repoId: "1505928484",
  environment: "production",
} as const;

/** The site's address: a sub-domain in the owner's existing Route 53 zone. */
export const DOMAIN = {
  domainName: "institute.jasonduffett.net",
  hostedZoneName: "jasonduffett.net",
} as const;

interface Settings {
  /** The account to deploy to; undefined only for an environment-agnostic synth with no credentials. */
  readonly account: string | undefined;
  /** Absolute path of the built site to upload. */
  readonly siteDir: string;
  /** The id of the `DOMAIN.hostedZoneName` zone in the deploy account; account-specific, so not committed. */
  readonly hostedZoneId: string;
  /** Where alarm notifications go; undefined leaves the alerts topic without subscribers. */
  readonly alertEmail: string | undefined;
}

/** Reads a string from CDK context: the `-c key=value` flag or `cdk.json`. */
type ContextReader = (key: string) => unknown;

const ACCOUNT_ID = /^\d{12}$/;
const HOSTED_ZONE_ID = /^Z[A-Z0-9]{1,31}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function optionalString(read: ContextReader, key: string): string | undefined {
  const value = read(key);
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string") throw new Error(`Context "${key}" must be a string.`);
  return value.trim();
}

function matching(key: string, value: string, pattern: RegExp, what: string): string {
  if (!pattern.test(value)) throw new Error(`Context "${key}" is not ${what}: "${value}".`);
  return value;
}

/** LAYER-4: the account must be named whenever credentials are present, and must match them. */
function resolveAccount(
  read: ContextReader,
  credentialAccount: string | undefined,
): string | undefined {
  const raw = optionalString(read, "account");
  const account =
    raw === undefined
      ? undefined
      : matching("account", raw, ACCOUNT_ID, "a 12-digit AWS account id");
  if (credentialAccount !== undefined) {
    if (account === undefined) {
      throw new Error(
        'Credentials are present, so name the target account with "-c account=<id>".',
      );
    }
    if (account !== credentialAccount) {
      throw new Error(
        `Context "account" (${account}) does not match the credentials' account (${credentialAccount}).`,
      );
    }
  }
  return account;
}

function resolveHostedZoneId(read: ContextReader): string {
  const value = optionalString(read, "hostedZoneId");
  if (value === undefined) {
    throw new Error(`Name the ${DOMAIN.hostedZoneName} hosted zone with "-c hostedZoneId=<id>".`);
  }
  return matching("hostedZoneId", value, HOSTED_ZONE_ID, "a Route 53 hosted zone id");
}

function resolveSiteDir(read: ContextReader, baseDir: string): string {
  const siteDir = resolve(baseDir, optionalString(read, "siteDir") ?? "../dist");
  if (!existsSync(resolve(siteDir, "index.html"))) {
    throw new Error(
      `${siteDir} has no index.html. Build the site first (npm run build at the repo root).`,
    );
  }
  return siteDir;
}

/**
 * @param read - CDK context lookup
 * @param env - the process environment; only `CDK_DEFAULT_ACCOUNT` is read
 * @param baseDir - the directory `siteDir` is relative to (the infra package)
 */
export function loadSettings(
  read: ContextReader,
  env: NodeJS.ProcessEnv,
  baseDir: string,
): Settings {
  const alertEmail = optionalString(read, "alertEmail");
  return {
    account: resolveAccount(read, env.CDK_DEFAULT_ACCOUNT),
    siteDir: resolveSiteDir(read, baseDir),
    hostedZoneId: resolveHostedZoneId(read),
    alertEmail:
      alertEmail === undefined
        ? undefined
        : matching("alertEmail", alertEmail, EMAIL, "an email address"),
  };
}
