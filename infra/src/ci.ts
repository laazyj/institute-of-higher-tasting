import { ArnPrincipal } from "aws-cdk-lib/aws-iam";

import { outputs } from "@composurecdk/cloudformation";
import { compose, ref } from "@composurecdk/core";
import {
  cdkBootstrapGrants,
  createManagedPolicyBuilder,
  createRoleBuilder,
  githubActions,
  type ManagedPolicyBuilderResult,
  type OidcProviderNativeBuilderResult,
  type RoleBuilderResult,
} from "@composurecdk/iam";

import {
  boundaryStatements,
  deployRoleStatements,
  executionStatements,
  type DeployScope,
} from "./deploy-permissions.js";

interface CiOptions {
  /** The repository allowed to deploy, pinned by id, and its deploy environment (limit it to `main`). */
  readonly github: {
    readonly owner: string;
    readonly repo: string;
    readonly ownerId: string;
    readonly repoId: string;
    readonly environment: string;
    /** The branch and workflow file that deploy. */
    readonly branch: string;
    readonly workflow: string;
  };
  /** Every region the app deploys to. */
  readonly regions: string[];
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
  const { github, regions, deployScope } = options;
  const { bootstrap } = deployScope;
  const { environment, branch, workflow, ...repository } = github;
  const branchRef = `refs/heads/${branch}`;
  return compose(
    {
      // The account's only GitHub OIDC provider: this account holds nothing else.
      oidcProvider: githubActions.nativeProvider(),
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
        .description(`GitHub Actions deploy role for ${repository.owner}/${repository.repo}`)
        .assumedBy(
          ref("oidcProvider", (r: OidcProviderNativeBuilderResult) =>
            githubActions.principal({
              ...repository,
              provider: r.provider,
              subjects: [githubActions.Subject.environment(environment)],
              // The environment is a GitHub setting, so also require the deploy
              // workflow on main: a misconfigured or missing environment then
              // still can't hand the role to another branch or workflow. `ref`
              // repeats the branch in job_workflow_ref on purpose, as a second pin.
              conditions: {
                StringEquals: {
                  ref: branchRef,
                  job_workflow_ref: `${repository.owner}/${repository.repo}/${workflow}@${branchRef}`,
                },
              },
            }),
          ),
        )
        .grant(
          cdkBootstrapGrants.assume(["file-publishing"], {
            regions,
            qualifier: bootstrap.qualifier,
          }),
        ),
      // Stands in for the bootstrap's deploy role, which the GitHub role can't
      // assume. Its trust names the GitHub role, which in the same account is
      // all AssumeRole needs (a grant on the GitHub role would be a cycle).
      siteDeployRole: createRoleBuilder()
        .roleName(bootstrap.deployRoleName)
        .description("Deploys the Institute of Higher Tasting site stack, and nothing else")
        .assumedBy(ref("deployRole", (r: RoleBuilderResult) => new ArnPrincipal(r.role.roleArn)))
        .addInlinePolicyStatements("deploy", deployRoleStatements(deployScope)),
    },
    {
      oidcProvider: [],
      boundaryPolicy: [],
      executionPolicy: [],
      deployRole: ["oidcProvider"],
      siteDeployRole: ["deployRole"],
    },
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
