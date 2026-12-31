#!/usr/bin/sh
set -e

ELECTRON_BIN="${UGRAM_ELECTRON_BIN:-}"
if [ -z "$ELECTRON_BIN" ]; then
  if [ -x /usr/lib/ugram/electron-runtime/electron ]; then
    ELECTRON_BIN=/usr/lib/ugram/electron-runtime/electron
  elif command -v electron >/dev/null 2>&1; then
    ELECTRON_BIN=electron
  elif command -v electron44 >/dev/null 2>&1; then
    ELECTRON_BIN=electron44
  elif command -v electron40 >/dev/null 2>&1; then
    ELECTRON_BIN=electron40
  else
    echo "ugram: no electron binary found" >&2
    exit 1
  fi
fi

unset ELECTRON_RUN_AS_NODE
export ELECTRON_LOAD_DIST=1
export UGRAM_ELECTRON_BIN="$ELECTRON_BIN"
export UGRAM_APP_DIR="/usr/lib/ugram"

PASSTHROUGH=0
for arg in "$@"; do
  case "$arg" in
    --dev-control|--ugram-dev-control|--foreground|--phone|--mobile|--android|--phone-lg|--tablet|--tablet-landscape|--desktop|--viewport|--viewport=*|tg:*|ugram:*)
      PASSTHROUGH=1
      break
      ;;
  esac
done

EXTRA_FLAGS="--class=ugram"
if [ -n "${WAYLAND_DISPLAY:-}" ] || [ "${XDG_SESSION_TYPE:-}" = "wayland" ]; then
  EXTRA_FLAGS="--class=ugram --ozone-platform=wayland --ozone-platform-hint=wayland --enable-features=WebRTCPipeWireCapturer --disable-features=Vulkan"
fi

if [ "$PASSTHROUGH" = "1" ]; then
  if [ "$1" = "--foreground" ]; then
    shift
  fi
  # shellcheck disable=SC2086
  exec "$ELECTRON_BIN" $EXTRA_FLAGS /usr/lib/ugram "$@"
fi

if [ -f /usr/lib/ugram/scripts/ugram-cli.mjs ] && command -v node >/dev/null 2>&1; then
  exec node /usr/lib/ugram/scripts/ugram-cli.mjs "$@"
fi

# shellcheck disable=SC2086
exec "$ELECTRON_BIN" $EXTRA_FLAGS /usr/lib/ugram "$@"
