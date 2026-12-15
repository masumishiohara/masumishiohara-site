// Pure server policy. A local editor MUST be loopback-only, have an owner
// GitHub CLI OAuth identity check, and carry a short-lived HttpOnly cookie.
// Never allow this path in Vercel Preview or Production.
import { createHmac, timingSafeEqual } from "node:crypto";
import { OWNER_GITHUB_ID, mayRunLocalEditor } from "./owner-auth-policy";

export const LOCAL_OWNER_COOKIE = "ms_owner_local_v1";
export const LOCAL_OWNER_MAX_AGE = 60 * 60 * 4;
const HEX_256 = /^[a-f0-9]{64}$/;
type Environment = Record<string, string | undefined>;

export function localOwnerModeConfigured(env: Environment = process.env) {
  const port = env.CMS_LOCAL_OWNER_PORT;
  const bootstrap = env.CMS_LOCAL_BOOT_ORIGIN;
  return mayRunLocalEditor(env) &&
    env.CMS_LOCAL_OWNER_MODE === "github-cli-verified" &&
    env.CMS_LOCAL_OWNER_GITHUB_ID === OWNER_GITHUB_ID &&
    HEX_256.test(env.CMS_LOCAL_OWNER_SECRET ?? "") &&
    typeof port === "string" &&
    /^[1-9]\d{3,4}$/.test(port) &&
    Number(port) < 65536 &&
    typeof bootstrap === "string" &&
    /^http:\/\/127\.0\.0\.1:[1-9]\d{1,4}$/.test(bootstrap) &&
    Number(bootstrap.split(":").at(-1)) < 65536;
}

export function localOwnerHost(env: Environment = process.env) {
  return "127.0.0.1:" + (env.CMS_LOCAL_OWNER_PORT ?? "3015");
}

export function localOwnerCookieValue(secret: string) {
  if (!HEX_256.test(secret)) throw Error("ローカル管理キーが不正です。");
  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update("masumi-shiohara-owner-local:v1")
    .digest("hex");
}

export function safeLocalOwnerMatch(actual: string | null | undefined,
                                    expected: string) {
  if (typeof actual !== "string" || !HEX_256.test(actual)) return false;
  return timingSafeEqual(Buffer.from(actual, "hex"),
    Buffer.from(expected, "hex"));
}
export function localOwnerSessionAuthorized(
  env: Environment, host: string | null | undefined,
  cookie: string | null | undefined,
) {
  if (!localOwnerModeConfigured(env) || host !== localOwnerHost(env))
    return false;
  return safeLocalOwnerMatch(
    cookie, localOwnerCookieValue(env.CMS_LOCAL_OWNER_SECRET!));
}
