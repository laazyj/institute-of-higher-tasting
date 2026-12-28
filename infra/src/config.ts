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
  toolkitStackName: "CDKToolkit-InstituteOfHigherTasting",
  /**
   * Replaces the bootstrap's own deploy role, whose CloudFormation actions
   * reach every stack in the account (and so every other stack's execution
   * role). This one can change only the site stack.
   */
  deployRoleName: "InstituteOfHigherTastingSiteDeploy",
} as const;

/** The site deploy role, in the synthesizer's placeholder form, for the site stack's CLI. */
export const SITE_DEPLOY_ROLE_ARN = `arn:\${AWS::Partition}:iam::\${AWS::AccountId}:role/${BOOTSTRAP.deployRoleName}`;

/** The public GitHub repository allowed to deploy. Ids pin it against a name being re-registered. */
export const GITHUB = {
  owner: "laazyj",
  repo: "institute-of-higher-tasting",
  ownerId: "762145",
  repoId: "1505928484",
  environment: "production",
  branch: "main",
  workflow: ".github/workflows/deploy.yml",
} as const;

/** Every resource is tagged with it, and the deploy reaches CloudFront distributions by it. */
export const PROJECT_TAG = { key: "project", value: GITHUB.repo } as const;

/** The site's address, with a hosted zone of its own in this account (see dns.ts). */
export const DOMAIN = {
  domainName: "institute.jasonduffett.net",
  /** The CloudFormation export holding the site zone's id, from the DNS stack. */
  zoneIdExport: "InstituteOfHigherTastingZoneId",
} as const;

/** Account-specific values are never committed: see the README's Inputs. */
interface Settings {
  /** The account the CI stack deploys to; undefined only for a synth with no credentials. */
  readonly account: string | undefined;
  /** Absolute path of the built site to upload. */
  readonly siteDir: string;
}

/** Reads a string from CDK context: the `-c key=value` flag or `cdk.json`. */
type ContextReader = (key: string) => unknown;

const ACCOUNT_ID = /^\d{12}$/;

function optionalString(read: ContextReader, key: string): string | undefined {
  const value = read(key);
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string") throw new Error(`Context "${key}" must be a string.`);
  return value.trim();
}

/** LAYER-4: the account must be named whenever credentials are present, and must match them. */
function resolveAccount(
  read: ContextReader,
  credentialAccount: string | undefined,
): string | undefined {
  const raw = optionalString(read, "account");
  if (raw !== undefined && !ACCOUNT_ID.test(raw)) {
    throw new Error(`Context "account" is not a 12-digit AWS account id: "${raw}".`);
  }
  const account = raw;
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
  return {
    account: resolveAccount(read, env.CDK_DEFAULT_ACCOUNT),
    siteDir: resolveSiteDir(read, baseDir),
  };
}
