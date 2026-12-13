import test from "node:test";
import assert from "node:assert/strict";
import {
  ADMIN_HOST, ADMIN_ORIGIN, OWNER_GITHUB_ID, isOwnerAuthConfigured,
  isCorrectAuthHost, isOwnerGitHubIdentity, mayRunLocalEditor,
} from "../lib/owner-auth-policy.ts";

const ready = {
  NODE_ENV: "production",
  VERCEL_ENV: "production",
  NEXTAUTH_URL: ADMIN_ORIGIN,
  NEXTAUTH_SECRET: "non-real-test-key-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456",
  ADMIN_GITHUB_CLIENT_ID: "test-client-id",
  ADMIN_GITHUB_CLIENT_SECRET: "non-real-test-client-secret",
};

test("GitHub numeric account ID, not name or email, is the owner", () => {
  assert.equal(OWNER_GITHUB_ID, "284662536");
  assert.equal(isOwnerGitHubIdentity("github", OWNER_GITHUB_ID), true);
  for (const [provider, id] of [
    ["github", "masumishiohara"], ["github", "284662537"],
    ["google", OWNER_GITHUB_ID], ["github", ""], ["", OWNER_GITHUB_ID],
  ]) assert.equal(isOwnerGitHubIdentity(provider, id), false);
});

test("a complete production OAuth configuration is required", () => {
  assert.equal(isOwnerAuthConfigured(ready), true);
  for (const key of [
    "NEXTAUTH_SECRET", "ADMIN_GITHUB_CLIENT_ID", "ADMIN_GITHUB_CLIENT_SECRET",
    "NEXTAUTH_URL", "VERCEL_ENV",
  ]) {
    assert.equal(isOwnerAuthConfigured({...ready, [key]:undefined}), false, key);
  }
  assert.equal(isOwnerAuthConfigured({...ready, NEXTAUTH_SECRET:"short"}), false);
  assert.equal(isOwnerAuthConfigured({...ready, NEXTAUTH_URL:"https://masumishiohara.com"}), false);
  assert.equal(isOwnerAuthConfigured({...ready, VERCEL_ENV:"preview"}), false);
  assert.equal(isOwnerAuthConfigured({...ready, VERCEL_ENV:"development"}), false);
  assert.equal(isOwnerAuthConfigured({...ready, ADMIN_GITHUB_CLIENT_ID:"   "}), false);
});

test("only canonical www host is accepted, not preview aliases", () => {
  assert.equal(isCorrectAuthHost(ADMIN_HOST), true);
  assert.equal(isCorrectAuthHost(ADMIN_HOST.toUpperCase()), true);
  assert.equal(isCorrectAuthHost("masumishiohara.com"), false);
  assert.equal(isCorrectAuthHost("masumishiohara-site-git-main-masumishioharas-projects.vercel.app"), false);
  assert.equal(isCorrectAuthHost("www.masumishiohara.com.attacker.test"), false);
  assert.equal(isCorrectAuthHost(null), false);
});

test("test editor runs without credentials only on a local developer machine", () => {
  assert.equal(mayRunLocalEditor({NODE_ENV:"development"}), true);
  assert.equal(mayRunLocalEditor({NODE_ENV:"development",VERCEL:"1"}), false);
  assert.equal(mayRunLocalEditor({NODE_ENV:"development",VERCEL_ENV:"preview"}), false);
  assert.equal(mayRunLocalEditor({NODE_ENV:"production"}), false);
});
