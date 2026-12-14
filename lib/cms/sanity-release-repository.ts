import "server-only";
import { createClient } from "next-sanity";
import {
  LIVE_POINTER_ID,
  type LivePointer, type ReleaseSnapshot,
} from "./release-manifest";
import type { ReleaseRepository } from "./release-service";

/**
 * This is intentionally an unpublished adapter, not an enabled API.
 * No invocation is allowed until the owner separately authorizes deploying
 * the publishing feature, enables the server-only flag, and provides a
 * dedicated Sanity write token. Never forward this token to the browser.
 */
export function createOwnerApprovedSanityRepository(): ReleaseRepository {
  if (process.env.CMS_SANITY_RELEASE_WRITES !== "owner-approved-production" ||
    process.env.CMS_SITE_RELEASE_SOURCE !== "sanity-release-pointer" ||
    !process.env.SANITY_CMS_RELEASE_TOKEN)
    throw Error("所有者承認済みの公開モードとサーバー側の専用トークンが必要です。");
  const client = createClient({
    projectId: "2jvxj72p",
    dataset: "production",
    apiVersion: "2026-03-01",
    perspective: "published",
    useCdn: false,
    token: process.env.SANITY_CMS_RELEASE_TOKEN,
  });
  return {
    pointer: () => client.getDocument<LivePointer>(LIVE_POINTER_ID),
    snapshot: (id: string) => client.getDocument<ReleaseSnapshot>(id),
    async commitAtomically(
      release, expectedRevision, nextReleaseId, previousReleaseId, now,
    ) {
      const current = await client.getDocument<LivePointer>(LIVE_POINTER_ID);
      if ((current?._rev ?? null) !== expectedRevision)
        throw Error("公開ポインタが別の操作で更新されました。処理を中止します。");
      let txn = client.transaction();
      if (release) {
        // The release snapshot and pointer are changed together, atomically.
        // A failure rolls back the entire Sanity mutation transaction.
        txn = txn.createIfNotExists(release);
      }
      const values = {
        releaseId: nextReleaseId, previousReleaseId,
        updatedAt: now,
      };
      if (current && expectedRevision) {
        txn = txn.patch(LIVE_POINTER_ID, (p) =>
          p.ifRevisionId(expectedRevision).set(values));
      } else if (!current && expectedRevision === null) {
        txn = txn.createIfNotExists({
          _id: LIVE_POINTER_ID,
          _type: "cmsLivePointer",
          ...values,
        });
      } else {
        throw Error("公開ポインタの更新条件を確認できません。");
      }
      await txn.commit({ visibility: "sync" });
      const pointer = await client.getDocument<LivePointer>(LIVE_POINTER_ID);
      if (!pointer) throw Error("公開ポインタの読み戻しに失敗しました。");
      return pointer;
    },
  };
}
