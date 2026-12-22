import { Fn } from "aws-cdk-lib";

const fail = (message: string): never => {
  throw new Error(message);
};

import { outputs } from "@composurecdk/cloudformation";
import { compose, ref } from "@composurecdk/core";
import { createHostedZoneBuilder, type HostedZoneBuilderResult } from "@composurecdk/route53";

interface DnsOptions {
  /** The site's host name. Its zone lives in this account; the parent zone delegates to it. */
  readonly domainName: string;
  /** The export the site and CI stacks import the zone id from. */
  readonly zoneIdExport: string;
}

/**
 * The site's own public hosted zone. The parent domain is in another AWS
 * account, so it delegates this name with an NS record holding the name
 * servers this stack outputs. Deployed from a workstation, once, before the
 * site: the certificate can only validate after the delegation is live.
 */
export function dnsSystem({ domainName, zoneIdExport }: DnsOptions) {
  return compose({ zone: createHostedZoneBuilder().zoneName(domainName) }, { zone: [] }).afterBuild(
    outputs({
      NameServers: {
        value: ref("zone", (r: HostedZoneBuilderResult) =>
          Fn.join(
            ", ",
            r.hostedZone.hostedZoneNameServers ?? fail("a public zone has name servers"),
          ),
        ),
        description: `Delegate ${domainName} to these with an NS record in its parent zone.`,
      },
      HostedZoneId: {
        value: ref("zone", (r: HostedZoneBuilderResult) => r.hostedZone.hostedZoneId),
        description: `The ${domainName} hosted zone, imported by the site and CI stacks.`,
        exportName: zoneIdExport,
      },
    }),
  );
}
