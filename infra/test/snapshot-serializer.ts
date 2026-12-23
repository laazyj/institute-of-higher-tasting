import { expect } from "vitest";

// CDK names bundled assets by SHA-256. Those hashes churn with every aws-cdk-lib
// release and with site content, and carry no infrastructure signal, so the
// snapshots record a placeholder instead.
const ASSET_HASH = /^[0-9a-f]{64}(\.zip)?$/;

expect.addSnapshotSerializer({
  test: (value: unknown) => typeof value === "string" && ASSET_HASH.test(value),
  serialize: (value: string) => (value.endsWith(".zip") ? '"<asset-hash>.zip"' : '"<asset-hash>"'),
});
