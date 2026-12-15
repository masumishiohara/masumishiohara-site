/**
 * Extra fail-closed gate for the production release API.
 *
 * Deliberately pure: it can be tested without a Sanity token, browser session,
 * writable dataset, or production deployment. It does not grant access: the
 * GitHub owner session and canonical Origin are checked separately.
 */
type ReleaseEnvironment = Record<string, string | undefined>;

const COMMIT_SHA = /^[a-f0-9]{40}$/;

export function isProductionReleaseReady(
  env: ReleaseEnvironment = process.env,
): boolean {
  return env.NODE_ENV === "production" &&
    env.VERCEL_ENV === "production" &&
    env.CMS_SANITY_RELEASE_WRITES === "owner-approved-production" &&
    env.CMS_SITE_RELEASE_SOURCE === "sanity-release-pointer" &&
    typeof env.SANITY_CMS_RELEASE_TOKEN === "string" &&
    env.SANITY_CMS_RELEASE_TOKEN.trim().length > 0 &&
    typeof env.VERCEL_GIT_COMMIT_SHA === "string" &&
    COMMIT_SHA.test(env.VERCEL_GIT_COMMIT_SHA);
}

/**
 * Refuse publication if the deployment SHA is absent. Without this comparison
 * an environment lacking VERCEL_GIT_COMMIT_SHA could accept a stale editor.
 */
export function matchesProductionReleaseCommit(
  requested: unknown,
  env: ReleaseEnvironment = process.env,
): boolean {
  return isProductionReleaseReady(env) &&
    typeof requested === "string" &&
    requested === env.VERCEL_GIT_COMMIT_SHA;
}

/** Both publication and restoration must originate from the deployed editor. */
export function isReleaseMutationOnCurrentDeployment(
  action: unknown,
  requestedSha: unknown,
  env: ReleaseEnvironment = process.env,
): boolean {
  return (action === "publish" || action === "restore") &&
    matchesProductionReleaseCommit(requestedSha, env);
}
