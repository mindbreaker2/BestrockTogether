#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT/android-engine"
GO=${GO:-go}
export CGO_ENABLED=0 GOOS=android
for spec in arm64:arm64-v8a; do
  GOARCH=${spec%:*}; export GOARCH
  out="$ROOT/app/src/main/jniLibs/${spec#*:}"
  mkdir -p "$out"
  "$GO" build -p 2 -trimpath -buildmode=pie -ldflags='-s -w' -o "$out/libbestrock_engine.so" ./cmd/nethernet-proxy
  chmod 755 "$out/libbestrock_engine.so"
done
