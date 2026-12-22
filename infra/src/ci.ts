import type { IOpenIdConnectProvider } from "aws-cdk-lib/aws-iam";

import { outputs } from "@composurecdk/cloudformation";
import { compose, ref } from "@composurecdk/core";
import {
  cdkBootstrapGrants,
  createRoleBuilder,
  githubActions,
  type RoleBuilderResult,
} from "@composurecdk/iam";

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
}

/**
 * The role GitHub Actions assumes to deploy the site. Only a job in the deploy
 * environment of this exact repository can assume it, and it can do nothing but
 * assume CDK's bootstrap roles for a deploy (VOCAB-2). Pull requests get no
 * role. Deployed once from a workstation and never by the pipeline, so CI
 * cannot widen its own trust.
 */
export function ciSystem({ github, regions, provider }: CiOptions) {
  const { environment, ...repository } = github;
  return compose(
    {
      deployRole: createRoleBuilder()
        .description(`GitHub Actions deploy role for ${github.owner}/${github.repo}`)
        .assumedBy(
          githubActions.principal({
            ...repository,
            provider,
            subjects: [githubActions.Subject.environment(environment)],
          }),
        )
        .grant(cdkBootstrapGrants.assume(["deploy", "file-publishing"], { regions })),
    },
    { deployRole: [] },
  ).afterBuild(
    outputs({
      DeployRoleArn: {
        value: ref("deployRole", (r: RoleBuilderResult) => r.role.roleArn),
        description: "Set as the GitHub Actions secret AWS_DEPLOY_ROLE_ARN.",
      },
    }),
  );
}
