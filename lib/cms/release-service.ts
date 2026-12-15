/**
 * Two-phase, immutable release orchestration. The repository adapter MUST
 * implement commitAtomically as a single transaction (never separate writes).
 * Safe to test with a memory-only adapter; cannot contact Sanity by itself.
 */
import {
  LIVE_POINTER_ID, openVerifiedRelease,
  type AllowedStaticImages, type LivePointer, type ReleaseSnapshot,
} from "./release-manifest";

export interface ReleaseRepository {
  pointer(): Promise<LivePointer | null>;
  snapshot(id: string): Promise<ReleaseSnapshot | null>;
  commitAtomically(
    snapshot: ReleaseSnapshot | null,
    expectedRevision: string | null,
    nextReleaseId: string | null,
    previousReleaseId: string | null,
    now: string,
  ): Promise<LivePointer>;
}
export type ReleaseContext = {
  staticImages: AllowedStaticImages;
  originalIds: string[];
};
export type PromotionRequest = {
  snapshot: ReleaseSnapshot;
  expectedRevision: string | null;
  // Owner must explicitly authorize this exact immutable sha, not a generic
  // "publish" flag in a client body.
  approvedSha256: string;
  ownerConfirmation: "publish-exact-revision";
  at?: string;
};
function comparePointer(
  current: LivePointer | null, revision: string | null,
) {
  if ((current?._rev ?? null) !== revision)
    throw Error("別の管理画面で公開版が更新されました。再監査してください。");
}
function checkState(pointer: LivePointer | null) {
  const valid = (id: unknown) => id === null ||
    (typeof id === "string" && /^cms\.release\.v1\.[a-f0-9]{64}$/.test(id));
  if (pointer && (pointer._id !== LIVE_POINTER_ID ||
      pointer._type !== "cmsLivePointer" || !pointer._rev ||
      !valid(pointer.releaseId) || !valid(pointer.previousReleaseId) ||
      pointer.releaseId === pointer.previousReleaseId))
    throw Error("現在の公開ポインタに不整合があります。");
}

async function verifyTarget(repository: ReleaseRepository, context: ReleaseContext, id: string) {
  const data = await repository.snapshot(id);
  if (!data || data._id !== id) throw Error("復元先の公開データが欠けているか一致しません。");
  openVerifiedRelease(data, context.staticImages, context.originalIds);
}
// A transaction can succeed even when its response or subsequent reads fail.
// Do not retry a mutation or claim success until both documents agree.
async function verifyCommit(repository: ReleaseRepository, context: ReleaseContext, expected: LivePointer) {
  if (expected.releaseId) await verifyTarget(repository, context, expected.releaseId);
  const actual = await repository.pointer();
  checkState(actual);
  if (!actual || actual._rev !== expected._rev || actual.releaseId !== expected.releaseId ||
      actual.previousReleaseId !== expected.previousReleaseId)
    throw Error("公開版の読み戻しが一致しません。再送せず公開状態を確認してください。");
}
export async function promoteRelease(
  repository: ReleaseRepository, context: ReleaseContext,
  request: PromotionRequest,
) {
  if (request.ownerConfirmation !== "publish-exact-revision" ||
    request.approvedSha256 !== request.snapshot.catalogSha256)
    throw Error("この公開版への明示的な承認が必要です。");
  openVerifiedRelease(request.snapshot, context.staticImages, context.originalIds);
  const current = await repository.pointer();
  checkState(current);
  comparePointer(current, request.expectedRevision);
  const oldReleaseId = current?.releaseId ?? null;
  if (oldReleaseId === request.snapshot._id)
    throw Error("この版はすでに公開されています。");
  if (oldReleaseId) await verifyTarget(repository, context, oldReleaseId);
  const existing = await repository.snapshot(request.snapshot._id);
  if (existing) {
    openVerifiedRelease(existing, context.staticImages, context.originalIds);
    if (existing.catalogJson !== request.snapshot.catalogJson)
      throw Error("同一識別子に異なる公開データが存在します。");
  }
  const newPointer = await repository.commitAtomically(
    request.snapshot, request.expectedRevision,
    request.snapshot._id, oldReleaseId,
    request.at || new Date().toISOString(),
  );
  checkState(newPointer);
  if (newPointer.releaseId !== request.snapshot._id || newPointer.previousReleaseId !== oldReleaseId)
    throw Error("公開先のポインタを確認できませんでした。");
  await verifyCommit(repository, context, newPointer);
  return {
    previousReleaseId: oldReleaseId,
    newReleaseId: request.snapshot._id,
    pointerRevision: newPointer._rev ?? null,
  };
}
export async function rollbackRelease(
  repository: ReleaseRepository, context: ReleaseContext,
  request: {
    expectedRevision: string | null;
    targetReleaseId: string | null;
    ownerConfirmation: "restore-exact-revision";
    at?: string;
  },
) {
  if (request.ownerConfirmation !== "restore-exact-revision")
    throw Error("復元対象と公開版の再確認が必要です。");
  const current = await repository.pointer();
  checkState(current);
  comparePointer(current, request.expectedRevision);
  if (!current) throw Error("復元できる公開履歴がありません。");
  if (request.targetReleaseId !== current.previousReleaseId)
    throw Error("直前の公開版以外には復元できません。");
  if (request.targetReleaseId) await verifyTarget(repository, context, request.targetReleaseId);
  const next = await repository.commitAtomically(
    null, request.expectedRevision,
    request.targetReleaseId, current.releaseId,
    request.at || new Date().toISOString(),
  );
  checkState(next);
  if (next.releaseId !== request.targetReleaseId || next.previousReleaseId !== current.releaseId)
    throw Error("復元後の公開版が一致しません。");
  await verifyCommit(repository, context, next);
  return {
    oldReleaseId: current.releaseId,
    currentReleaseId: next.releaseId,
    pointerRevision: next._rev ?? null,
  };
}
