import test from "node:test";
import assert from "node:assert/strict";
import {
  LOCAL_OWNER_COOKIE, LOCAL_OWNER_MAX_AGE,
  localOwnerModeConfigured, localOwnerCookieValue,
  localOwnerHost, localOwnerSessionAuthorized, safeLocalOwnerMatch,
} from "../lib/owner-local-policy.ts";

const owner = {
  NODE_ENV: "development", CMS_LOCAL_OWNER_MODE: "github-cli-verified",
  CMS_LOCAL_OWNER_GITHUB_ID: "284662536",
  CMS_LOCAL_OWNER_SECRET: "8".repeat(64),
  CMS_LOCAL_OWNER_PORT: "3025",
  CMS_LOCAL_BOOT_ORIGIN: "http://127.0.0.1:39999",
};
const authentic = localOwnerCookieValue(owner.CMS_LOCAL_OWNER_SECRET);

test("localhost editor requires cryptographic cookie and correct numeric GitHub owner identity", () => {
  assert.equal(localOwnerModeConfigured(owner), true);
  assert.equal(localOwnerHost(owner), "127.0.0.1:3025");
  assert.equal(LOCAL_OWNER_COOKIE, "ms_owner_local_v1");
  assert.equal(LOCAL_OWNER_MAX_AGE, 14400);
  assert.equal(authentic.length, 64);
  assert.equal(authentic === owner.CMS_LOCAL_OWNER_SECRET, false);
  assert.equal(localOwnerSessionAuthorized(owner, "127.0.0.1:3025", authentic), true);
  for (const cookie of ["", "8".repeat(64), "00".repeat(32), "fake",
    "f".repeat(64), null, undefined]) {
    assert.equal(localOwnerSessionAuthorized(owner, "127.0.0.1:3025", cookie), false);
  }
});
test("local owner gate denies LAN, Preview, Production, forged hosts and incomplete OAuth", () => {
  for (const host of ["localhost:3025", "127.0.0.1:3015",
    "127.0.0.1:3025.evil.invalid", "0.0.0.0:3025",
    "www.masumishiohara.com", null, undefined]) {
    assert.equal(localOwnerSessionAuthorized(owner, host, authentic), false);
  }
  const corrupt = [
    { NODE_ENV: "production" }, { VERCEL: "1" },
    { VERCEL_ENV: "preview" }, { VERCEL_ENV: "production" },
    { CMS_LOCAL_OWNER_GITHUB_ID: "284662537" },
    { CMS_LOCAL_OWNER_MODE: "preview" },
    { CMS_LOCAL_OWNER_SECRET: "short" },
    { CMS_LOCAL_OWNER_SECRET: undefined },
    { CMS_LOCAL_BOOT_ORIGIN: "http://attacker.example:39999" },
    { CMS_LOCAL_OWNER_PORT: "0" },
    { CMS_LOCAL_OWNER_PORT: "65536" },
  ];
  for (const overrides of corrupt) {
    const altered = { ...owner, ...overrides };
    assert.equal(localOwnerModeConfigured(altered), false, JSON.stringify(overrides));
    assert.equal(localOwnerSessionAuthorized(altered, "127.0.0.1:3025", authentic),
      false, JSON.stringify(overrides));
  }
});
test("comparison is timing-safe for well-formed hex and rejects malformed values", () => {
  assert.equal(safeLocalOwnerMatch(authentic, authentic), true);
  assert.equal(safeLocalOwnerMatch("A".repeat(64), authentic), false);
  assert.equal(safeLocalOwnerMatch("a".repeat(63), authentic), false);
  assert.equal(safeLocalOwnerMatch(null, authentic), false);
});
