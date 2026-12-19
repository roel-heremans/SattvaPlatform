#!/usr/bin/env bash
# Puts a portable Java (Temurin JRE 21, Linux x64) in the git-ignored .tools/jre/.
# The Firestore emulator needs Java. Nothing outside this repo is changed.
# To update: take the new link and checksum from https://adoptium.net/temurin/releases/
set -euo pipefail

RELEASE="jdk-21.0.13.1%2B2"
ARCHIVE="OpenJDK21U-jre_x64_linux_hotspot_21.0.13.1_2.tar.gz"
SHA256="18f44fab9065217f3ba61d0eef8a7b5f3c3713aa7293001b0d4ac10ede3850f0"
URL="https://github.com/adoptium/temurin21-binaries/releases/download/$RELEASE/$ARCHIVE"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="$ROOT/.tools/jre"

if [ -x "$TARGET/bin/java" ]; then
  echo "Java is already set up in $TARGET"
  exit 0
fi
if [ -e "$TARGET" ]; then
  echo "$TARGET exists but holds no Java. Remove it and run this again." >&2
  exit 1
fi
if [ "$(uname -s)-$(uname -m)" != "Linux-x86_64" ]; then
  echo "This script only supports Linux x64. Install Java 21 yourself instead." >&2
  exit 1
fi

mkdir -p "$ROOT/.tools"
WORK="$(mktemp -d "$ROOT/.tools/jre-download.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

curl --proto '=https' --proto-redir '=https' -fsSL -o "$WORK/$ARCHIVE" "$URL"
echo "$SHA256  $WORK/$ARCHIVE" | sha256sum --check --quiet

# Unpack into a new folder, and only move it into place once it is complete.
mkdir "$WORK/jre"
tar -xzf "$WORK/$ARCHIVE" -C "$WORK/jre" --strip-components=1 --no-same-owner
mv "$WORK/jre" "$TARGET"
"$TARGET/bin/java" -version
