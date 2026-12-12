"""Pinned, single-fixture contract between the local editor and the test server."""
import base64
import json
import re
from dataclasses import dataclass
from urllib.parse import urlsplit

from server import Gate
from vault import ORIGINAL, ROOT, SOURCE, pack, require, sha

PHOTO = ORIGINAL.with_name("009.jpg")
TARGET = {
    "slotId": SOURCE["slotId"], "seriesSlug": SOURCE["seriesSlug"],
    "assetPath": SOURCE["assetPath"], "sourcePage": "app/page.tsx",
    "sourceExpression": "primarySeries.heroImage", "verified": True,
    "label": "英語トップページ・右側メイン作品",
}
ADJUSTMENTS = ("fitPercent", "offsetX", "offsetY", "paddingColor")


def slot_digest():
    source = (ROOT / TARGET["sourcePage"]).read_text()
    require(source.count('data-editor-slot="home-hero"') == 1)
    tags = re.findall(r"<img\s[^>]+?/>", source)
    slot, = [tag for tag in tags if 'data-editor-slot="home-hero"' in tag]
    require("src={primarySeries.heroImage}" in slot and "data-editor-asset={primarySeries.heroImage}" in slot)
    return sha(pack([TARGET, slot]))


@dataclass(frozen=True)
class Review:
    """Created by the trusted test driver at download, never by the HTTP client."""
    origin: str
    page_hash: str
    report_hash: str
    original_hash: str
    candidate_hash: str
    slot_hash: str

    @classmethod
    def pin(cls, origin, snapshot, text):
        url = urlsplit(origin)
        require(origin == f"http://localhost:{url.port}" and url.port)
        return cls(origin, sha(snapshot.encode()), sha(text.encode()), sha(ORIGINAL.read_bytes()),
                   sha(PHOTO.read_bytes()), slot_digest())

    def evidence(self):
        require(sha(ORIGINAL.read_bytes()) == self.original_hash and slot_digest() == self.slot_hash)
        return dict(reportSha256=self.report_hash, pageSha256=self.page_hash,
                    originalSha256=self.original_hash, slotSha256=self.slot_hash)

    def validate(self, text, draft, image):
        require(sha(text.encode()) == self.report_hash and draft["sourceTarget"] == TARGET)
        report = json.loads(text)
        require(report["schemaVersion"] == 1 and report["dryRun"] is True
                and report["publicationApproved"] is False and report["status"] == "本番確認未完了")
        source = report["source"]
        require(source["type"] == "preview" and source["origin"] == self.origin
                and source["path"] == "/" and source["pageSha256"] == self.page_hash)
        require(report["checks"] == dict(publishedSource=False, sourceUnchanged=True, draftsUnchanged=True))
        change, = report["changes"]
        require(change["checks"] == dict(uniqueSlotAndSource=True, originalMatches=True, decoded=True,
                                         layoutUnchanged=True, pc=True, smartphone=True))
        require(change["slotId"] == TARGET["slotId"] and change["seriesId"] == TARGET["seriesSlug"]
                and change["location"] == TARGET["label"] and change["updatedAt"] == draft["savedAt"])
        require(change["original"] == dict(path=SOURCE["assetPath"], sha256=self.original_hash,
                                            referenceSha256=self.original_hash))
        require(draft["name"] == PHOTO.name and draft["mime"] == "image/jpeg")
        require(sha(image) == self.candidate_hash and change["candidate"] == dict(
            fileName=PHOTO.name, sizeBytes=len(image), sha256=self.candidate_hash))
        values = {key: draft[key] for key in ADJUSTMENTS}
        require(pack(change["adjustments"]) == pack(values))
        return dict(sourceTarget=SOURCE, mime=draft["mime"], sha256=self.candidate_hash, **values)


class EditorGate(Gate):
    def __init__(self, origin, vault, review):
        super().__init__(origin, vault)
        self.review = review

    def upload(self, body, cookie):
        require(set(body) == {"token", "expected", "image", "draft", "report", "evidence"})
        evidence = self.review.evidence()
        require(body["evidence"] == evidence)
        image = base64.b64decode(body["image"], validate=True)
        meta = self.review.validate(body["report"], body["draft"], image)
        require(self.vault.read(body["expected"]["revision"])["sha256"] == self.review.original_hash)
        rev = self.vault.upload(body["token"], body["expected"], image, meta,
                                lambda: self.guard(cookie, "edit"), evidence=evidence)
        return dict(revision=rev, evidence=evidence)

    def guard(self, cookie, role):
        super().guard(cookie, role)
        # Also runs after the backup readback, immediately before the switch.
        if role == "approve":
            self.review.evidence()

    def begin(self, body, cookie):
        if body["action"] == "switch":
            self.guard(cookie, "approve")
            rev = body["args"]["revision"]
            require(self.vault.read(rev)["review"] == self.review.evidence())
        return super().begin(body, cookie)
