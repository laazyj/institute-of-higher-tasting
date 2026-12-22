# Infrastructure

The AWS hosting for the Institute of Higher Tasting, described with
[composureCDK](https://github.com/laazyj/composureCDK). Before changing it, read
`docs/agent-rules.md` in the installed `@composurecdk/core` package and follow it;
the rule ids in comments (`LAYER-4`, `VOCAB-2`, ...) refer to it.

The game is a static site, so the hosting is small:

- **`InstituteOfHigherTastingSite`**: a private, versioned S3 bucket that only the
  CloudFront distribution can read (origin access control); CloudFront serving
  `https://institute.jasonduffett.net` over HTTPS only (TLS 1.2+), with strict
  security headers including a `Content-Security-Policy`; the certificate and
  A/AAAA records in the existing `jasonduffett.net` hosted zone; access logs; and
  alarms that email an alert address. Each deploy uploads the built site and
  clears the CloudFront cache.
- **`InstituteOfHigherTastingCi`**: everything a deploy may do, deployed once
  from a workstation with your own credentials and never by the pipeline:
  - the IAM role GitHub Actions assumes, through OpenID Connect, so no AWS keys
    exist anywhere. Only a job in this repository's `production` environment can
    assume it, and it can do nothing but assume this app's CDK deploy and
    file-publishing roles. Pull requests get no AWS access.
  - the CloudFormation **execution policy** for this app's own CDK bootstrap
    (qualifier `ihtasting`), in place of the AdministratorAccess a default
    bootstrap gives CloudFormation. It reaches only the site's resources: names
    CloudFormation generates from the site stack's name, DNS changes to
    `institute.jasonduffett.net` and names under it, and its certificate,
    distribution and alarms. Other CDK apps in the account keep their own
    bootstrap, untouched.
  - a **permissions boundary**. CloudFormation may create a role only with it
    attached, and it caps every role at what the site upload needs, so a deploy
    can't create its way to more access.

**What protects the account.** A deploy can change only what the execution
policy allows (see `src/deploy-permissions.ts`). Which code deploys is still
GitHub's call: the `production` environment accepts only `main`, `main` accepts
only reviewed pull requests, and the environment's required reviewer approves
each deploy; set all three up in step 4 below. Nothing that runs dependency code
holds AWS access: the deploy workflow builds and tests in a job with no OIDC
permission, and installs the CDK app with install scripts disabled before it
asks for a token.

Both stacks are in `us-east-1`, where CloudFront needs its certificate and
publishes its metrics, so nothing has to cross regions.

## Layout

| File            | What it holds                                                     |
| --------------- | ----------------------------------------------------------------- |
| `src/config.ts` | Every input: committed constants and validated CDK context        |
| `src/app.ts`    | The stacks, app-wide policies and which system goes where         |
| `src/site.ts`   | The site: bucket, distribution, headers, certificate, DNS, upload |
| `src/ci.ts`     | The GitHub Actions deploy role                                    |
| `src/main.ts`   | The CDK entry point                                               |
| `test/`         | Template tests and one snapshot per stack                         |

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

To look at the templates, build the site at the repo root first (`npm ci && npm
run build`), then:

```sh
npx cdk synth -c hostedZoneId=Z0000000000000EXAMPLE
```

With AWS credentials in your shell, also pass `-c account=<id>`: the app
refuses to synthesize for credentials without naming the account they are for.

### Context

The app reads these with `-c key=value`. None are committed: they are specific
to the AWS account.

| Key            | Required         | Meaning                                                                                   |
| -------------- | ---------------- | ----------------------------------------------------------------------------------------- |
| `hostedZoneId` | always           | The id of the `jasonduffett.net` public hosted zone                                       |
| `account`      | with credentials | The 12-digit account to deploy to; synth fails if the credentials are for another account |
| `alertEmail`   | no               | Where alarm emails go; without it the alerts topic has no subscriber                      |
| `siteDir`      | no               | The built site, relative to `infra/`; default `../dist`                                   |

## One-time AWS setup

The site build (`npm run build` at the repo root, writing `dist/`) has to exist
first: both the app and the deploy workflow need it. Then, done once, by the
account owner, with administrator credentials for the account
that holds the `jasonduffett.net` zone. Nobody else needs those credentials.

1. **Find the hosted zone id:**

   ```sh
   aws route53 list-hosted-zones-by-name --dns-name jasonduffett.net \
     --query 'HostedZones[0].Id' --output text
   ```

   Use the part after `/hostedzone/`.

2. **Deploy the deploy permissions.** This stack uses your own credentials
   directly, so it needs no bootstrap. Build the site first, since the app
   synthesizes both stacks. The role uses the account's existing GitHub OIDC
   provider, which the jasonduffett.net app owns (an account can hold only one).

   ```sh
   npm ci && npm run build          # at the repo root
   cd infra && npm ci
   npx cdk deploy InstituteOfHigherTastingCi \
     -c account=<account-id> -c hostedZoneId=<zone-id>
   ```

   Read the IAM changes it prints before accepting. Note the `ExecutionPolicyArn`
   and `DeployRoleArn` outputs.

3. **Bootstrap CDK for this app** in `us-east-1`, under its own qualifier and
   with the execution policy from step 2. This adds a second toolkit stack beside
   the account's default one, which stays as it is.

   ```sh
   npx cdk bootstrap aws://<account-id>/us-east-1 \
     --qualifier ihtasting \
     --toolkit-stack-name CDKToolkit-InstituteOfHigherTasting \
     --cloudformation-execution-policies <ExecutionPolicyArn>
   ```

4. **Configure GitHub** under the repository's _Settings_:
   - _Branches_ (or _Rules_) → protect `main`: require a pull request with an
     approving review before merging, and block force pushes.
   - _Environments_ → new environment **`production`**. Under _Deployment
     branches and tags_ choose _Selected branches_ and add `main`, and add
     yourself as a **required reviewer**, so each deploy waits for your approval.
   - In that environment, add the **secrets** `AWS_DEPLOY_ROLE_ARN` (the output
     above) and `ALERT_EMAIL` (optional), and the **variable** `HOSTED_ZONE_ID`.
     The alert address is a secret so that it never appears in this public
     repository's logs.
   - _Secrets and variables_ → _Actions_ → _Variables_ → new **repository**
     variable `DEPLOY_ENABLED` = `true`. The deploy workflow skips until it is set.

5. **Deploy:** push to `main`, or run the _deploy_ workflow by hand. The first
   deploy takes 10 to 20 minutes while the certificate validates and CloudFront
   provisions. Then confirm the subscription email from AWS Notifications.

   The execution policy is written from the template, not yet proven against
   AWS. If a deploy fails with `AccessDenied`, CloudFormation rolls back and its
   events name the missing action: add it to `src/deploy-permissions.ts`, as
   narrowly as it allows, and repeat step 2.

Both stacks have termination protection on. To delete one, turn that off in the
CloudFormation console first. The site bucket and its logs are retained on
deletion.

## Security notes

- The `Content-Security-Policy` in `src/site.ts` allows only same-origin scripts,
  styles, fonts and images (plus `data:` images), no inline script or style, no
  network requests, and no framing. A change that needs more should loosen one
  directive for a named reason; the tests reject `unsafe-*`, wildcards and
  external origins.
- The deploy role is pinned to this repository and its owner by numeric id, so a
  repository that later takes the name cannot assume it.
- Actions in the workflows are pinned to commit SHAs.
