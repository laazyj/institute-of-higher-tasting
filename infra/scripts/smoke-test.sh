#!/usr/bin/env bash
# Checks the live site against a cloud assembly: the security headers must
# match the deployed template exactly, and every file of the site must load,
# so a loosened policy or a broken upload fails here rather than at the party.
#
# Usage: smoke-test.sh <cloud assembly dir>
set -euo pipefail

assembly=${1:?usage: smoke-test.sh <cloud assembly dir>}
template="$assembly/InstituteOfHigherTastingSite.template.json"
headers_policy='.Resources[] | select(.Type == "AWS::CloudFront::ResponseHeadersPolicy")
  | .Properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig'

site=$(jq -r '.Outputs.SiteUrl.Value' "$template")
expected_csp=$(jq -r "$headers_policy | .ContentSecurityPolicy.ContentSecurityPolicy" "$template")
expected_hsts=$(jq -r "$headers_policy | \"max-age=\(.StrictTransportSecurity.AccessControlMaxAgeSec)\"" "$template")

headers=$(curl --fail --silent --show-error --dump-header - --output /dev/null "$site/")
header() { grep -i "^$1:" <<<"$headers" | head -n1 | cut -d' ' -f2- | tr -d '\r'; }
check() {
  local actual
  actual=$(header "$1")
  [ "$actual" = "$2" ] || { echo "$1 differs: expected '$2', got '$actual'"; exit 1; }
  echo "ok $1"
}
check content-security-policy "$expected_csp"
check strict-transport-security "$expected_hsts"

index=$(find "$assembly" -maxdepth 2 -path "$assembly/asset.*/index.html" | head -n1)
[ -n "$index" ] || { echo "no site asset in $assembly"; exit 1; }
(cd "$(dirname "$index")" && find . -type f -printf '%P\n') | while read -r file; do
  curl --fail --silent --show-error --output /dev/null "$site/$file"
  echo "ok /$file"
done
