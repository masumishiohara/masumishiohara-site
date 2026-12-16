#!/bin/sh
# Check out only the pinned public revision. No production credentials needed.
set -eu
umask 077
here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
(cd "$here" && sha256sum -c SHA256SUMS)
target=${1:?Specify a new directory}
mkdir -- "$target"
cd -- "$target"
git init -q
git fetch --depth=1 --no-tags https://github.com/masumishiohara/masumishiohara-site.git refs/heads/safety/timecapsule-20261216-1930-main-57f2a3e
test "$(git rev-parse FETCH_HEAD)" = 57f2a3e0823d0ce83eccf60439f505822af17176
test "$(git rev-parse 'FETCH_HEAD^{tree}')" = 1093f38a115fcedcbb52f61cbef8da77962f0ac2
git checkout -q --detach FETCH_HEAD
git fsck --strict --full
sha256sum -c "$here/FILES.sha256"
echo 'PASS 449 files / TC-20261216-1930-JST'
