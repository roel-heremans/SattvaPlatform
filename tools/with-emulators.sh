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
  echo "Java 21 is needed. Run tools/setup-java.sh first." >&2
  exit 1
fi

# Keep the downloaded emulators and the Firebase CLI's settings inside the repo.
export FIREBASE_EMULATORS_PATH="$ROOT/.tools/emulators"
export XDG_CONFIG_HOME="$ROOT/.tools/config"

exec "$ROOT/node_modules/.bin/firebase" emulators:exec \
  --project demo-sattva --only "$1" "$2"
