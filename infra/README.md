# Infrastructure

The AWS hosting for The Institute for Palate Psychometrics, described with
[composureCDK](https://github.com/laazyj/composureCDK). Before changing it, read
`docs/agent-rules.md` in the installed `@composurecdk/core` package and follow
it; the rule ids in comments (`LAYER-4`, `VOCAB-2`, ...) refer to it.

The game is a static site, so the hosting is small:

- **`InstituteSite`**: a private, versioned S3 bucket that only the CloudFront
  distribution can read (origin access control); CloudFront serving
  `https://institute.jasonduffett.net` over HTTPS only (TLS 1.2+), with strict
  security headers including a `Content-Security-Policy`; the certificate and
  A/AAAA records in the site's own hosted zone; access logs; and alarms that
  email an alert address. Each deploy uploads the built site and clears the
  CloudFront cache.
- **`InstituteOfHigherTastingDns`**: the public hosted zone for
  `institute.jasonduffett.net`. The `jasonduffett.net` zone lives in another AWS
  account, so it delegates this name here with one NS record. Deployed once from
  a workstation, like the CI stack.
- **`InstituteOfHigherTastingCi`**: everything a deploy may do, deployed once
  from a workstation with your own credentials and never by the pipeline:
  - the account's GitHub OIDC provider, and the IAM role GitHub Actions assumes
    through it, so no AWS keys exist anywhere. Only a job in this repository's
    `production` environment can assume it, and it can do nothing but assume the
    site deploy role below and this app's CDK file-publishing role. Pull
    requests get no AWS access.
  - the **site deploy role**, which the CDK command line uses in place of the
    bootstrap's own deploy role. That one may run change sets on any stack in
    the account, and CloudFormation runs each stack under that stack's own
    execution role, which for any other CDK app is usually AdministratorAccess.
    This one can only create and run change sets on the site stack, under this
    app's execution role, and can't delete the stack.
  - the CloudFormation **execution policy** for this app's own CDK bootstrap
    (qualifier `ihtasting`), in place of the AdministratorAccess a default
    bootstrap gives CloudFormation. It reaches names CloudFormation generates
    from the site stack's name, DNS changes in the site's zone to
    `institute.jasonduffett.net` and names under it, and the site's certificate
    and alarms. CloudFront puts no names in its ARNs, so distributions are
    reached by the `project` tag instead: a deploy can only create one that
    carries it, and only change, tag or delete one that already does. Response
    headers policies and origin access controls take no tags, so those still
    reach every one in the account, which holds only this site.
  - a **permissions boundary**. CloudFormation may create a role only with it
    attached, and it caps every role at what the site upload needs, so a deploy
    can't create its way to more access.

**What protects the account.** A deploy can touch only the site stack, and can
change only what the execution policy allows (see `src/deploy-permissions.ts`).
Which code deploys is still GitHub's call: the `production` environment accepts
only `main`, `main` accepts only pull requests that pass the required checks (no
approving review is required), and the environment's required reviewer approves
each deploy; set all three up in step 1 below. The role itself also requires the
`deploy.yml` workflow on `main`. Only the AWS CDK command line runs with AWS
credentials: the deploy workflow builds, tests and synthesizes in a job with no
OIDC permission, then deploys the synthesized templates without running the app.

Every stack is in `us-east-1`, where CloudFront needs its certificate and
publishes its metrics, so nothing has to cross regions.

## Layout

| File                        | What it holds                                                      |
| --------------------------- | ------------------------------------------------------------------ |
| `src/config.ts`             | Every input: committed constants and validated CDK context         |
| `src/app.ts`                | The stacks, app-wide policies and which system goes where          |
| `src/site.ts`               | The site: bucket, distribution, headers, certificate, DNS, upload  |
| `src/dns.ts`                | The site's hosted zone, delegated from the parent domain's account |
| `src/ci.ts`                 | The deploy roles and the bootstrap's policies                      |
| `src/deploy-permissions.ts` | What a deploy, and the roles it creates, may do                    |
| `src/main.ts`               | The CDK entry point                                                |
| `test/`                     | Template tests and one snapshot per stack                          |

## Working on it

Node 22 or later. No AWS credentials are needed to build or test.

```sh
cd infra
npm ci
npm run build   # type-check
npm run lint    # eslint and prettier
npm test        # template tests and snapshots
npx vitest run -u   # accept a snapshot change, after reading its diff
```

To look at the templates, build the site at the repo root first
(`npm ci && npm run build`), then run `npx cdk synth`. With AWS credentials in
your shell, also pass `-c account=<id>`: the app refuses to synthesize for
credentials without naming the account they are for.

### Inputs

Nothing account-specific is committed, and the site template holds none of it,
so CI can synthesize it without credentials.

| Input        | Where                | Meaning                                                                                                       |
| ------------ | -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `account`    | `-c` context         | The 12-digit account the DNS and CI stacks deploy to; required, and checked, whenever credentials are present |
| `siteDir`    | `-c` context         | The built site, relative to `infra/`; default `../dist`                                                       |
| `AlertEmail` | site stack parameter | Where alarm emails go; hidden in the console (`NoEcho`)                                                       |

Give the parameter to a deploy with `--parameters AlertEmail=<address>`. The
site stack imports its zone id from the DNS stack's
`InstituteOfHigherTastingZoneId` export.

## One-time AWS setup

Done once, by the account owner, with administrator credentials for the site's
own AWS account (not the one that holds `jasonduffett.net`). Nobody else needs
those credentials. The site build (`npm run build` at the repo root, writing
`dist/`) has to exist first, since the app synthesizes every stack.

1. **Configure GitHub first,** so that the environment the deploy role trusts is
   protected before the role exists. Under the repository's _Settings_:
   - _Environments_ → new environment **`production`**. Under _Deployment
     branches and tags_ choose _Selected branches_ and add `main`. Add yourself
     as a **required reviewer**: this is the human gate, and each deploy waits
     for your approval. Leave _Prevent self-review_ off, or you can't approve
     your own deploys.
   - _Rules_ → _Rulesets_ → a ruleset for `main`: require a pull request (with 0
     required approvals, since you can't approve your own pull requests),
     require the `verify` status check, and block force pushes and deletions.
     Leave the bypass list empty.
   - _Actions_ → _General_: require approval for workflow runs from all outside
     collaborators.

   Even if one of these slips, the role also trusts only `deploy.yml` running on
   `main`, so no other branch or workflow can assume it.

2. **Deploy the zone and the deploy permissions.** These stacks use your own
   credentials directly, so they need no bootstrap. The CI stack creates the
   account's GitHub OIDC provider; an account can hold only one, so if this
   account already has one, this step fails and the CI stack must import it
   instead.

   ```sh
   cd infra && npm ci
   npx cdk deploy InstituteOfHigherTastingDns InstituteOfHigherTastingCi -c account=<account-id>
   ```

   Read the IAM changes it prints before accepting. Note the `NameServers`,
   `ExecutionPolicyArn` and `DeployRoleArn` outputs.

3. **Delegate the name.** The `jasonduffett.net` zone is managed by the CDK app
   in [`laazyj/jasonduffett.net`](https://github.com/laazyj/jasonduffett.net),
   in its own account. Put the four `NameServers` from step 2 in the `institute`
   `NS` record in that repository's `packages/cdk/src/zone-records.ts`. Merging
   the change to `main` there deploys it; don't add the record in the console,
   or that deploy fails because the record already exists. Check it with
   `dig +short NS institute.jasonduffett.net` before deploying the site: the
   certificate can't validate until the delegation answers. (Automating this
   with a cross-account delegation role was considered and left out: it would
   give this account standing write access to the parent zone.)

   The zone is retained and its logical id pinned, so its name servers don't
   change. If it is ever recreated, update that record to the new `NameServers`.

4. **Bootstrap CDK for this app** in `us-east-1`, under its own qualifier and
   with the execution policy from step 2. Run it from `infra/`: `cdk.json` names
   the toolkit stack (`CDKToolkit-InstituteOfHigherTasting`).

   ```sh
   npx cdk bootstrap aws://<account-id>/us-east-1 \
     --qualifier ihtasting \
     --cloudformation-execution-policies <ExecutionPolicyArn>
   ```

5. **Give the pipeline its inputs.** In the `production` environment, add the
   **secrets** `AWS_DEPLOY_ROLE_ARN` (from step 2) and `ALERT_EMAIL`. The alert
   address is a secret so that it never appears in this public repository's
   logs. Then, under _Secrets and variables_ → _Actions_ → _Variables_, add the
   **repository** variable `DEPLOY_ENABLED` = `true`. The deploy workflow skips
   until it is set.

6. **Deploy:** push to `main`, or run the _deploy_ workflow by hand, and approve
   the deploy. The first one takes 10 to 20 minutes while the certificate
   validates and CloudFront provisions. Then confirm the subscription email from
   AWS Notifications.

   The execution policy is written from the template, not yet proven against
   AWS. If a deploy fails with `AccessDenied`, CloudFormation rolls back and its
   events name the missing action: add it to `src/deploy-permissions.ts`, as
   narrowly as it allows, and redeploy the CI stack as in step 2.

   A first deploy that fails ends in `ROLLBACK_FAILED` if CloudFormation can't
   clean up what it made. Then, in the CloudFormation console, turn off the site
   stack's termination protection and delete it, choosing to retain any resource
   it can't delete; delete those leftovers (and the retained, empty buckets and
   log group) by hand before deploying again.

Every stack has termination protection on. To delete one, turn that off in the
CloudFormation console first. The site bucket and its logs are retained on
deletion.

## Security notes

- The `Content-Security-Policy` in `src/site.ts` allows only same-origin
  scripts, styles, fonts and images (plus `data:` images), no inline script or
  style, no network requests, and no framing. A change that needs more should
  loosen one directive for a named reason; the tests reject `unsafe-*`,
  wildcards and external origins. After each deploy, the smoke test checks the
  live header against the template exactly and fetches every file of the site.
- The deploy role is pinned to this repository and its owner by numeric id, so a
  repository that later takes the name cannot assume it.
- Actions in the workflows are pinned to commit SHAs, and Dependabot proposes
  updates to them and to the infra packages.
