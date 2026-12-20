#!/usr/bin/env bash
# Runs a command while the Firebase emulators are up, then stops them.
# Usage: tools/with-emulators.sh <emulators> <command>
#   e.g. tools/with-emulators.sh auth,firestore 'node --test tests/e2e/'
# Always uses the demo project, which the emulators never connect to real Firebase.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

# Use the portable Java if tools/setup-java.sh installed it, otherwise the one on PATH.
if [ -x "$ROOT/.tools/jre/bin/java" ]; then
  export JAVA_HOME="$ROOT/.tools/jre"
  export PATH="$JAVA_HOME/bin:$PATH"
elif ! command -v java >/dev/null; then
  echo "Java 21 or later is needed. Run tools/setup-java.sh first." >&2
  exit 1
fi

# The first line is for example: openjdk version "21.0.13" 2026-10-20. Java 8 calls itself "1.8".
FOUND="$(java -version 2>&1 || true)"
MAJOR="$(sed -nE '/version "/{s/.*version "([0-9]+).*/\1/p;q}' <<<"$FOUND")"
if [ "${MAJOR:-0}" -lt 21 ]; then
  echo "Java 21 or later is needed, but $(command -v java) says:" >&2
  echo "${FOUND:-nothing}" >&2
  echo "Run tools/setup-java.sh to put Java 21 in this folder, without changing your own Java." >&2
  exit 1
fi

# Keep the downloaded emulators and the Firebase CLI's settings inside the repo.
export FIREBASE_EMULATORS_PATH="$ROOT/.tools/emulators"
export XDG_CONFIG_HOME="$ROOT/.tools/config"

exec "$ROOT/node_modules/.bin/firebase" emulators:exec \
  --project demo-sattva --only "$1" "$2"
