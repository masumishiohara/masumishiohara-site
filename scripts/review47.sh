#!/usr/bin/env bash
set -euo pipefail
export REVIEW_DIR=artifacts/bulk
# This strictly isolated CI-only login exemption is never used on the owner PC.
export CMS_ISOLATED_QA_MODE=synthetic-ci
export CI=true
mkdir -p "$REVIEW_DIR"
exec > >(tee "$REVIEW_DIR/checks.log") 2>&1
python scripts/inventory47.py
node --test tests/owner_auth_guard.test.mjs
node_modules/.bin/tsc --noEmit --incremental false
node_modules/.bin/next dev -H 127.0.0.1 -p 3047 > "$REVIEW_DIR/server.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
curl --retry 15 --retry-delay 2 --retry-connrefused -fsS -o /dev/null http://127.0.0.1:3047/ja/kanri-demo/visual/batch
kill -0 "$server"
python tests/bulk_review.py
python tests/gallery_touch.py
python tests/gallery_safety.py
python tests/gallery_baseline.py
