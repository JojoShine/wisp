#!/usr/bin/env bash
set -euo pipefail

if [ "$(uname -s)" != "Darwin" ]; then
  echo "Wisp installer is for macOS only."
  exit 1
fi

ARCH_RAW="$(uname -m)"
if [ "$ARCH_RAW" = "arm64" ]; then
  ARCH="aarch64"
else
  ARCH="x64"
fi

OSS_BASE="https://tbtparent-me.oss-cn-hangzhou.aliyuncs.com/Download/wisp"
MANIFEST_URL="https://tbtparent.me/wisp/latest.json"
FALLBACK_VERSION="0.1.3"

VERSION="$(curl -fsSL "$MANIFEST_URL" 2>/dev/null | sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1 || true)"
if [ -z "$VERSION" ]; then
  VERSION="$FALLBACK_VERSION"
fi

DMG_URL="${OSS_BASE}/v${VERSION}/Wisp_${VERSION}_${ARCH}.dmg"
TMP_DIR="$(mktemp -d)"
MOUNT_DIR="${TMP_DIR}/mnt"
DMG_FILE="${TMP_DIR}/Wisp.dmg"

cleanup() {
  if [ -d "$MOUNT_DIR" ]; then
    hdiutil detach "$MOUNT_DIR" -quiet >/dev/null 2>&1 || true
  fi
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

echo "-> Downloading Wisp v${VERSION} (${ARCH})..."
curl -fL --progress-bar "$DMG_URL" -o "$DMG_FILE"

echo "-> Mounting DMG..."
mkdir -p "$MOUNT_DIR"
hdiutil attach "$DMG_FILE" -nobrowse -quiet -mountpoint "$MOUNT_DIR"

echo "-> Installing to /Applications/Wisp.app..."
rm -rf "/Applications/Wisp.app"
ditto "${MOUNT_DIR}/Wisp.app" "/Applications/Wisp.app"
xattr -cr "/Applications/Wisp.app" >/dev/null 2>&1 || true

echo "-> Done! Launching Wisp v${VERSION}..."
open -a "/Applications/Wisp.app"
