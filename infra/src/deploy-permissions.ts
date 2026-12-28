import { Arn, Aws } from "aws-cdk-lib";

import { createStatementBuilder, type StatementBuilder } from "@composurecdk/iam";

/**
 * What CloudFormation may do when CDK deploys the site, and the most any role
 * it creates may do. These replace the AdministratorAccess that a default
 * `cdk bootstrap` gives CloudFormation, so a deploy can only touch the site's
 * own resources and cannot create a role with more access than the boundary.
 */

export interface DeployScope {
  /** This app's own CDK bootstrap and the names of what the CI stack adds to it. */
  readonly bootstrap: {
    readonly qualifier: string;
    readonly executionPolicyName: string;
    readonly boundaryPolicyName: string;
    readonly toolkitStackName: string;
    readonly deployRoleName: string;
  };
  /** The site stack's name: CloudFormation prefixes the names it generates with it. */
  readonly stackName: string;
  readonly region: string;
  /** The site's own hosted zone, the only one a deploy may read or change. */
  readonly hostedZoneId: string;
  /** The site's host name, the only one its certificate may be requested for. */
  readonly domainName: string;
  readonly alarmNamePrefix: string;
  /**
   * The tag every site resource carries. CloudFront puts no names in its
   * ARNs, so the site's distribution is told apart by this tag instead.
   */
  readonly projectTag: { readonly key: string; readonly value: string };
}

const allow = (actions: string[], resources: string[]) =>
  createStatementBuilder().allow().actions(actions).resources(resources);

/** An ARN in this account; `region` and `account` are empty for global services that omit them. */
const arn = (service: string, resource: string, region = "", account: string = Aws.ACCOUNT_ID) =>
  Arn.format({ partition: Aws.PARTITION, service, region, account, resource });

/** Only a resource that already carries the project tag. */
const carriesProjectTag = ({ projectTag }: DeployScope) => ({
  StringEquals: { [`aws:ResourceTag/${projectTag.key}`]: projectTag.value },
});

/** Only a request that tags the new resource with the project tag. */
const requestsProjectTag = ({ projectTag }: DeployScope) => ({
  StringEquals: { [`aws:RequestTag/${projectTag.key}`]: projectTag.value },
});

/** CloudFormation names generated resources `<StackName>-<LogicalId>-<suffix>`, bucket names in lower case. */
function names(scope: DeployScope) {
  const { stackName, region, bootstrap } = scope;
  const bucket = (name: string) => arn("s3", name, "", "");
  return {
    buckets: [bucket(`${stackName.toLowerCase()}-*`)],
    objects: [bucket(`${stackName.toLowerCase()}-*/*`)],
    assets: bucket(`cdk-${bootstrap.qualifier}-assets-${Aws.ACCOUNT_ID}-${region}`),
    roles: arn("iam", `role/${stackName}-*`),
    functions: arn("lambda", `function:${stackName}-*`, region),
    logGroups: arn("logs", `log-group:${stackName}-*`, region),
    topics: arn("sns", `${stackName}-*`, region),
    alarms: arn("cloudwatch", `alarm:${scope.alarmNamePrefix}*`, region),
    distributions: arn("cloudfront", "distribution/*"),
    hostedZone: arn("route53", `hostedzone/${scope.hostedZoneId}`, "", ""),
    bootstrapVersion: arn("ssm", `parameter/cdk-bootstrap/${bootstrap.qualifier}/version`, region),
    executionRole: arn(
      "iam",
      `role/cdk-${bootstrap.qualifier}-cfn-exec-role-${Aws.ACCOUNT_ID}-${region}`,
    ),
    stack: arn("cloudformation", `stack/${stackName}/*`, region),
    boundary: arn("iam", `policy/${bootstrap.boundaryPolicyName}`),
  };
}

/**
 * What the CDK CLI may do to deploy the site: change sets on the site stack
 * only, under this app's execution role only. Unlike the bootstrap's own
 * deploy role, it can't reach another stack, which CloudFormation would run
 * under that stack's own (often admin) execution role.
 */
export function deployRoleStatements(scope: DeployScope): StatementBuilder[] {
  const { region, bootstrap } = scope;
  const n = names(scope);
  return [
    allow(
      [
        "cloudformation:CreateChangeSet",
        "cloudformation:DescribeChangeSet",
        "cloudformation:ExecuteChangeSet",
        "cloudformation:DeleteChangeSet",
        "cloudformation:DescribeStacks",
        "cloudformation:DescribeStackEvents",
        "cloudformation:GetTemplate",
        "cloudformation:GetTemplateSummary",
        "cloudformation:RollbackStack",
        "cloudformation:ContinueUpdateRollback",
        "cloudformation:UpdateTerminationProtection",
      ],
      // The CDK CLI's default change set name; the stack ARN is the real scope.
      [n.stack, arn("cloudformation", "changeSet/cdk-deploy-change-set/*", region)],
    ),
    allow(
      ["cloudformation:DescribeStacks"],
      [arn("cloudformation", `stack/${bootstrap.toolkitStackName}/*`, region)],
    ),
    allow(["iam:PassRole"], [n.executionRole]),
    allow(["ssm:GetParameter", "ssm:GetParameters"], [n.bootstrapVersion]),
    allow(["s3:GetObject*", "s3:GetBucket*", "s3:List*"], [n.assets, `${n.assets}/*`]),
    allow(["sts:GetCallerIdentity"], ["*"]).allowWildcardResources(true),
  ];
}

/** The CloudFormation execution policy for the site stack. */
export function executionStatements(scope: DeployScope): StatementBuilder[] {
  const { region, domainName } = scope;
  const n = names(scope);
  const withBoundary = { StringEquals: { "iam:PermissionsBoundary": n.boundary } };
  return [
    allow(["ssm:GetParameters"], [n.bootstrapVersion]),
    allow(["s3:GetObject"], [`${n.assets}/*`]),
    allow(["s3:*"], [...n.buckets, ...n.objects]),
    // Every site bucket is retained, so a deploy never deletes one, nor needs
    // to drop its public access block.
    createStatementBuilder()
      .deny()
      .actions(["s3:DeleteBucket", "s3:DeletePublicAccessBlock"])
      .resources(n.buckets),
    // Roles only for the stack, and only with the boundary attached.
    allow(
      [
        "iam:CreateRole",
        "iam:PutRolePolicy",
        "iam:AttachRolePolicy",
        "iam:PutRolePermissionsBoundary",
      ],
      [n.roles],
    ).conditions(withBoundary),
    allow(
      [
        "iam:GetRole",
        "iam:GetRolePolicy",
        "iam:DeleteRole",
        "iam:DeleteRolePolicy",
        "iam:DetachRolePolicy",
        "iam:UpdateAssumeRolePolicy",
        "iam:TagRole",
        "iam:UntagRole",
        "iam:PassRole",
      ],
      [n.roles],
    ),
    allow(
      [
        "lambda:CreateFunction",
        "lambda:DeleteFunction",
        "lambda:GetFunction",
        "lambda:GetFunctionConfiguration",
        "lambda:UpdateFunctionCode",
        "lambda:UpdateFunctionConfiguration",
        "lambda:InvokeFunction",
        "lambda:TagResource",
        "lambda:UntagResource",
        "lambda:ListTags",
      ],
      [n.functions],
    ),
    allow(
      ["lambda:PublishLayerVersion", "lambda:GetLayerVersion", "lambda:DeleteLayerVersion"],
      [arn("lambda", "layer:*", region)],
    ),
    allow(
      [
        "logs:CreateLogGroup",
        "logs:DeleteLogGroup",
        "logs:PutRetentionPolicy",
        "logs:DeleteRetentionPolicy",
        "logs:TagResource",
        "logs:UntagResource",
        "logs:ListTagsForResource",
      ],
      [n.logGroups],
    ),
    // CloudFront standard logging (v2): its delivery source, destination and delivery.
    allow(
      [
        "logs:PutDeliverySource",
        "logs:GetDeliverySource",
        "logs:DeleteDeliverySource",
        "logs:PutDeliveryDestination",
        "logs:GetDeliveryDestination",
        "logs:DeleteDeliveryDestination",
        "logs:CreateDelivery",
        "logs:GetDelivery",
        "logs:UpdateDeliveryConfiguration",
        "logs:DeleteDelivery",
        "logs:TagResource",
        "logs:UntagResource",
        "logs:ListTagsForResource",
      ],
      [
        arn("logs", "delivery-source:*", region),
        arn("logs", "delivery-destination:*", region),
        arn("logs", "delivery:*", region),
      ],
    ),
    allow(
      [
        "logs:DescribeLogGroups",
        "logs:DescribeDeliverySources",
        "logs:DescribeDeliveryDestinations",
        "logs:DescribeDeliveries",
      ],
      ["*"],
    ).allowWildcardResources(true),
    // A new distribution must carry the project tag, and only a distribution
    // that already carries it can be read, changed, tagged or deleted, so
    // TagResource can't bring another distribution into reach.
    allow(["cloudfront:CreateDistribution"], [n.distributions]).conditions(
      requestsProjectTag(scope),
    ),
    allow(
      [
        "cloudfront:UpdateDistribution",
        "cloudfront:DeleteDistribution",
        "cloudfront:GetDistribution",
        "cloudfront:GetDistributionConfig",
        "cloudfront:TagResource",
        "cloudfront:UntagResource",
        "cloudfront:ListTagsForResource",
        "cloudfront:AllowVendedLogDeliveryForResource",
      ],
      [n.distributions],
    ).conditions(carriesProjectTag(scope)),
    // Origin access controls and response headers policies take no tags and
    // no names, so these reach every one in the account; it holds only the site.
    allow(
      [
        "cloudfront:CreateOriginAccessControl",
        "cloudfront:UpdateOriginAccessControl",
        "cloudfront:DeleteOriginAccessControl",
        "cloudfront:GetOriginAccessControl",
        "cloudfront:CreateResponseHeadersPolicy",
        "cloudfront:UpdateResponseHeadersPolicy",
        "cloudfront:DeleteResponseHeadersPolicy",
        "cloudfront:GetResponseHeadersPolicy",
      ],
      [
        arn("cloudfront", "origin-access-control/*"),
        arn("cloudfront", "response-headers-policy/*"),
      ],
    ),
    // ACM issues the certificate's ARN at request time, so a request is scoped by its domain instead.
    allow(["acm:RequestCertificate"], ["*"])
      .allowWildcardResources(true)
      .conditions({ "ForAllValues:StringEquals": { "acm:DomainNames": [domainName] } }),
    allow(
      [
        "acm:DescribeCertificate",
        "acm:DeleteCertificate",
        "acm:AddTagsToCertificate",
        "acm:RemoveTagsFromCertificate",
        "acm:ListTagsForCertificate",
      ],
      [arn("acm", "certificate/*", region)],
    ),
    // DNS: only the site's own zone, whose every name is the site's.
    allow(
      [
        "route53:ChangeResourceRecordSets",
        "route53:GetHostedZone",
        "route53:ListResourceRecordSets",
      ],
      [n.hostedZone],
    ),
    allow(["route53:GetChange"], [arn("route53", "change/*", "", "")]),
    allow(
      [
        "sns:CreateTopic",
        "sns:DeleteTopic",
        "sns:GetTopicAttributes",
        "sns:SetTopicAttributes",
        "sns:Subscribe",
        "sns:Unsubscribe",
        "sns:GetSubscriptionAttributes",
        "sns:SetSubscriptionAttributes",
        "sns:TagResource",
        "sns:UntagResource",
        "sns:ListTagsForResource",
      ],
      [n.topics],
    ),
    allow(
      [
        "cloudwatch:PutMetricAlarm",
        "cloudwatch:DeleteAlarms",
        "cloudwatch:DescribeAlarms",
        "cloudwatch:TagResource",
        "cloudwatch:UntagResource",
        "cloudwatch:ListTagsForResource",
      ],
      [n.alarms],
    ),
  ];
}

/** The most any role the site stack creates may do: what the site upload needs. */
export function boundaryStatements(scope: DeployScope): StatementBuilder[] {
  const n = names(scope);
  return [
    allow(["s3:GetBucket*", "s3:GetObject*", "s3:List*"], [n.assets, `${n.assets}/*`]),
    allow(
      [
        "s3:GetBucket*",
        "s3:GetObject*",
        "s3:List*",
        "s3:PutObject*",
        "s3:DeleteObject*",
        "s3:Abort*",
      ],
      [...n.buckets, ...n.objects],
    ),
    allow(
      ["cloudfront:CreateInvalidation", "cloudfront:GetInvalidation"],
      [n.distributions],
    ).conditions(carriesProjectTag(scope)),
    allow(["logs:CreateLogStream", "logs:PutLogEvents"], [`${n.logGroups}:*`]),
  ];
}
