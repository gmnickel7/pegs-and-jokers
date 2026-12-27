#!/bin/bash
# Starts the game. It uses a Node.js that is already on this Mac if there is one. If not, it
# fetches the one file it needs into a folder that every game started this way can share.
set -o pipefail
cd "$(dirname "$0")" || exit 1
SHARED="$HOME/.board-games"
mkdir -p "$SHARED"

works() { [ -x "$1" ] && "$1" -e 'process.exit(parseInt(process.versions.node) < 22 ? 1 : 0)' 2>/dev/null; }

# The connector that lets friends in is kept there too.
export CLOUDFLARED_BIN="$SHARED/cloudflared"

NODE=""
for candidate in "$(command -v node)" "$SHARED/node" /opt/homebrew/bin/node /usr/local/bin/node \
  "$HOME"/.*-node/bin/node "$HOME"/.nvm/versions/node/*/bin/node; do
  if works "$candidate"; then NODE="$candidate"; break; fi
done

if [ -z "$NODE" ]; then
  echo "Getting Node.js, which runs the game. This happens once and takes about 110 MB."
  case "$(uname -s)" in Darwin) OS=darwin ;; *) OS=linux ;; esac
  CPU="$(uname -m | sed 's/x86_64/x64/;s/aarch64/arm64/')"
  NAME="node-v22.24.0-$OS-$CPU"
  PART="$(mktemp -d "$SHARED/part.XXXXXX")"
  curl -fsSL "https://nodejs.org/dist/v22.24.0/$NAME.tar.gz" | tar xzf - --strip-components=2 -C "$PART" "$NAME/bin/node" \
    && mv -f "$PART/node" "$SHARED/node"
  rm -rf "$PART"
  NODE="$SHARED/node"
  works "$NODE" || { echo "Could not download Node.js. Check your connection and try again."; exit 1; }
fi
if [ ! -d node_modules/ws ] || [ ! -f dist/server/start.js ]; then
  # This is the source code, not the ready-made zip. Installing it also builds it.
  if command -v npm >/dev/null; then npm ci || exit 1
  else echo "Some files are missing. Download the ready-made zip from the Releases page instead."; exit 1; fi
fi
exec "$NODE" dist/server/start.js "$@"
