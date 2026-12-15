// Next dev can run handlers in different workers. Keep one grant per launcher
// outside the checkout, shared across those workers and never under public/.
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LOCAL_OWNER_MAX_AGE, localOwnerModeConfigured } from "./owner-local-policy";

function file(name: string) {
  if (!localOwnerModeConfigured() || !process.env.CMS_LOCAL_SESSION_DIR)
    throw Error("管理室を起動し直してください");
  return join(process.env.CMS_LOCAL_SESSION_DIR, name);
}

export function startLocalSession() {
  try {
    // Only one concurrent request can consume this launch.
    unlinkSync(file("pending"));
    const until = Date.now() + LOCAL_OWNER_MAX_AGE * 1000;
    writeFileSync(file("active"), String(until), { flag: "wx", mode: 0o600 });
    return true;
  } catch { return false; }
}

export function localExpiry() {
  try {
    const value = Number(readFileSync(file("active"), "utf8"));
    const now = Date.now();
    if (Number.isSafeInteger(value) && value > now &&
        value <= now + LOCAL_OWNER_MAX_AGE * 1000) return value;
  } catch { /* Missing or revoked. */ }
  return 0;
}

export function endLocalSession() {
  unlinkSync(file("active"));
}
