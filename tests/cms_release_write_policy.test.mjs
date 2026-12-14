import test from "node:test";
import assert from "node:assert/strict";
import {
  isProductionReleaseReady,
  matchesProductionReleaseCommit,
  isReleaseMutationOnCurrentDeployment,
} from "../lib/cms/release-write-policy.ts";

const sha = "a".repeat(40);
const valid = {
  NODE_ENV: "production",
  VERCEL_ENV: "production",
  CMS_SANITY_RELEASE_WRITES: "owner-approved-production",
  CMS_SITE_RELEASE_SOURCE: "sanity-release-pointer",
  SANITY_CMS_RELEASE_TOKEN: "test-only-placeholder",
  VERCEL_GIT_COMMIT_SHA: sha,
};

test("release is enabled only for an explicitly authorized production deployment", () => {
  assert.equal(isProductionReleaseReady(valid), true);
  for (const key of Object.keys(valid)) {
    assert.equal(isProductionReleaseReady({ ...valid, [key]: undefined }), false, key);
  }
  assert.equal(isProductionReleaseReady({ ...valid, VERCEL_ENV: "preview" }), false);
  assert.equal(isProductionReleaseReady({ ...valid, VERCEL_ENV: "development" }), false);
  assert.equal(isProductionReleaseReady({ ...valid, SANITY_CMS_RELEASE_TOKEN: "  " }), false);
  assert.equal(isProductionReleaseReady({ ...valid, VERCEL_GIT_COMMIT_SHA: "not-a-sha" }), false);
  assert.equal(isProductionReleaseReady({ ...valid, VERCEL_GIT_COMMIT_SHA: "A".repeat(40) }), false);
  assert.equal(isProductionReleaseReady({ ...valid, CMS_SANITY_RELEASE_WRITES: "true" }), false);
});

test("release request must identify exactly the deployed commit", () => {
  assert.equal(matchesProductionReleaseCommit(sha, valid), true);
  assert.equal(matchesProductionReleaseCommit("b".repeat(40), valid), false);
  assert.equal(matchesProductionReleaseCommit(undefined, valid), false);
  assert.equal(matchesProductionReleaseCommit(null, valid), false);
  assert.equal(matchesProductionReleaseCommit(sha, { ...valid, VERCEL_GIT_COMMIT_SHA: undefined }), false);
  assert.equal(matchesProductionReleaseCommit(sha, { ...valid, VERCEL_ENV: "preview" }), false);
});

test("both publication and restoration reject stale, unknown or absent deployments", () => {
  for (const action of ["publish", "restore"]) {
    assert.equal(isReleaseMutationOnCurrentDeployment(action, sha, valid), true, action);
    assert.equal(isReleaseMutationOnCurrentDeployment(action, "b".repeat(40), valid), false, action);
    assert.equal(isReleaseMutationOnCurrentDeployment(action, undefined, valid), false, action);
    assert.equal(isReleaseMutationOnCurrentDeployment(action, sha,
      { ...valid, VERCEL_GIT_COMMIT_SHA: undefined }), false, action);
    assert.equal(isReleaseMutationOnCurrentDeployment(action, sha,
      { ...valid, VERCEL_ENV: "preview" }), false, action);
  }
  assert.equal(isReleaseMutationOnCurrentDeployment("upload", sha, valid), false);
});
