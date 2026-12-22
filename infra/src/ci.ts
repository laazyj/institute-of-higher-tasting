import type { IOpenIdConnectProvider } from "aws-cdk-lib/aws-iam";

import { outputs } from "@composurecdk/cloudformation";
import { compose, ref } from "@composurecdk/core";
import {
  cdkBootstrapGrants,
  createManagedPolicyBuilder,
  createRoleBuilder,
  githubActions,
  type ManagedPolicyBuilderResult,
  type RoleBuilderResult,
} from "@composurecdk/iam";

import { boundaryStatements, executionStatements, type DeployScope } from "./deploy-permissions.js";

interface CiOptions {
  /** The repository allowed to deploy, pinned by id, and its deploy environment (limit it to `main`). */
  readonly github: {
    readonly owner: string;
    readonly repo: string;
    readonly ownerId: string;
    readonly repoId: string;
    readonly environment: string;
  };
  /** Every region the app deploys to. */
  readonly regions: string[];
  /** The account's GitHub OIDC provider, which another app owns (ALARM-4: one per account). */
  readonly provider: IOpenIdConnectProvider;
  /** What a site deploy may reach: see deploy-permissions.ts. */
  readonly deployScope: DeployScope;
}

/**
 * Everything a deploy is allowed to do: the GitHub Actions deploy role, the
 * CloudFormation execution policy for this app's CDK bootstrap, and the
 * boundary for roles the site creates. Deployed once from a workstation, never
 * by the pipeline. infra/README.md explains how they fit together.
 */
export function ciSystem(options: CiOptions) {
  const { github, regions, provider, deployScope } = options;
  const { bootstrap } = deployScope;
  const { environment, ...repository } = github;
  return compose(
    {
      boundaryPolicy: createManagedPolicyBuilder()
        .managedPolicyName(bootstrap.boundaryPolicyName)
        .description("The most a role created by the Institute of Higher Tasting site stack may do")
        .addStatements(boundaryStatements(deployScope)),
      executionPolicy: createManagedPolicyBuilder()
        .managedPolicyName(bootstrap.executionPolicyName)
        .description(
          "What CloudFormation may do when deploying the Institute of Higher Tasting site",
        )
        .addStatements(executionStatements(deployScope)),
      deployRole: createRoleBuilder()
        .description(`GitHub Actions deploy role for ${github.owner}/${github.repo}`)
        .assumedBy(
          githubActions.principal({
            ...repository,
            provider,
            subjects: [githubActions.Subject.environment(environment)],
          }),
        )
        .grant(
          cdkBootstrapGrants.assume(["deploy", "file-publishing"], {
            regions,
            qualifier: bootstrap.qualifier,
          }),
        ),
    },
    { boundaryPolicy: [], executionPolicy: [], deployRole: [] },
  ).afterBuild(
    outputs({
      ExecutionPolicyArn: {
        value: ref("executionPolicy", (r: ManagedPolicyBuilderResult) => r.policy.managedPolicyArn),
        description: "Pass to cdk bootstrap --cloudformation-execution-policies.",
      },
      DeployRoleArn: {
        value: ref("deployRole", (r: RoleBuilderResult) => r.role.roleArn),
        description: "Set as the GitHub Actions secret AWS_DEPLOY_ROLE_ARN.",
      },
    }),
  );
}
