import test from "node:test";
import assert from "node:assert/strict";
import { isValidNewProjectCode, isValidProjectSlug } from "../lib/cms/project-identifiers.ts";

test("new project codes always yield valid release slugs", () => {
  const valid = ["AB", "MS-CS", "A1", "A-2", "A" + "B".repeat(35)];
  for (const code of valid) {
    assert.equal(isValidNewProjectCode(code), true, code);
    assert.equal(isValidProjectSlug(code.toLowerCase()), true, code);
  }
});

test("reject trailing and repeated hyphens that the release validator rejects", () => {
  for (const code of ["AB-", "AB--CD", "A-", "A--B", "-AB", "AB_1",
    "AB/1", "A", "A" + "B".repeat(36), "ab", ""]) {
    assert.equal(isValidNewProjectCode(code), false, code);
  }
  for (const slug of ["ab-", "ab--cd", "-ab", "ab_cd", "ab/cd", ""]) {
    assert.equal(isValidProjectSlug(slug), false, slug);
  }
});
