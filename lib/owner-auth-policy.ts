// Pure policy: safe to test without contacting GitHub or handling secrets.
export const OWNER_GITHUB_ID = "284662536"; // GitHub numeric account ID, not a display name.
export const ADMIN_HOST = "www.masumishiohara.com";
export const ADMIN_ORIGIN = "https://" + ADMIN_HOST;

type Environment = Record<string, string | undefined>;

// A Preview build or incomplete OAuth configuration must stay completely closed.
export function isOwnerAuthConfigured(env: Environment = process.env) {
  return env.VERCEL_ENV === "production" &&
    env.NEXTAUTH_URL === ADMIN_ORIGIN &&
    typeof env.NEXTAUTH_SECRET === "string" &&
    env.NEXTAUTH_SECRET.length >= 32 &&
    !!env.ADMIN_GITHUB_CLIENT_ID?.trim() &&
    !!env.ADMIN_GITHUB_CLIENT_SECRET?.trim();
}

export function isCorrectAuthHost(host: string | null | undefined) {
  return host?.toLowerCase() === ADMIN_HOST;
}

export function isOwnerGitHubIdentity(provider?: string, id?: string) {
  return provider === "github" && id === OWNER_GITHUB_ID;
}

export function mayRunLocalEditor(env: Environment = process.env) {
  return env.NODE_ENV === "development" && !env.VERCEL_ENV && !env.VERCEL;
}
