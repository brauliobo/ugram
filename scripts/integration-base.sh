#!/usr/bin/env bash
# Puts the integration tests on a copy of an older commit, to prove a scenario is unchanged
# behaviour. Usage: scripts/integration-base.sh [dir] [commit]
set -euo pipefail
root=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
id=$(printf '%s' "$root" | sha1sum | cut -c1-8)
dir=${1:-/tmp/ugram-int-base-$(basename "$root")-$id}
commit=${2:-da7f214d9}

if [ ! -d "$dir/src" ]; then
  mkdir -p "$dir"
  git -C "$root" archive "$commit" | tar -x -C "$dir"
  ln -sfn "$(readlink -f "$root/node_modules")" "$dir/node_modules"
fi
for path in src/tests/telegramApi src/tests/integration src/tests/fakes src/tests/mocks e2e/integration \
  vitest.integration.config.mjs vite.integration.config.mjs playwright.integration.config.mjs; do
  if [ -e "$root/$path" ]; then
    mkdir -p "$dir/$(dirname "$path")"
    rm -rf "${dir:?}/$path"
    cp -r "$root/$path" "$dir/$path"
  fi
done
echo "$dir"
