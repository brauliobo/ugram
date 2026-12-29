#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "scripts/build-macos-dmg.sh must be run on macOS (Darwin)." >&2
  exit 1
fi

ARCH="$(uname -m)"
if [[ "$ARCH" == "arm64" ]]; then
  DMG_ARCH="arm64"
else
  DMG_ARCH="x64"
fi

APP_NAME="Ugram"
BUNDLE_ID="dev.ugram.app"
VERSION="$(node -p "require('./package.json').version")"
REV_COUNT="$(git rev-list --count HEAD 2>/dev/null || echo 0)"
SHORT_SHA="$(git rev-parse --short=7 HEAD 2>/dev/null || echo dev)"
OUT_DIR="${OUT_DIR:-$ROOT_DIR/release}"
DMG_NAME="${APP_NAME}-${VERSION}-${DMG_ARCH}.dmg"
DMG_PATH="${OUT_DIR}/${DMG_NAME}"

ELECTRON_APP="$ROOT_DIR/node_modules/electron/dist/Electron.app"
if [[ ! -d "$ELECTRON_APP" ]]; then
  if [[ ! -f "$ROOT_DIR/node_modules/electron/install.js" ]]; then
    echo "Electron package not found — installing dependencies..."
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 pnpm install --frozen-lockfile --ignore-scripts
  fi
  echo "Downloading Electron.app binary via node_modules/electron/install.js..."
  node "$ROOT_DIR/node_modules/electron/install.js"
fi
if [[ ! -d "$ELECTRON_APP" ]]; then
  echo "ERROR: Electron.app still missing at $ELECTRON_APP" >&2
  exit 1
fi

echo "==> Building production web bundle (NO_SOURCEMAP=1)..."
NO_SOURCEMAP=1 pnpm run build

STAGE_DIR="$(mktemp -d "${TMPDIR:-/tmp}/ugram-dmg-stage.XXXXXX")"
trap 'rm -rf "$STAGE_DIR"' EXIT

APP_BUNDLE="${STAGE_DIR}/${APP_NAME}.app"
echo "==> Staging ${APP_NAME}.app (${DMG_ARCH})..."
cp -R "$ELECTRON_APP" "$APP_BUNDLE"

# Rename main executable from Electron -> Ugram
if [[ -f "${APP_BUNDLE}/Contents/MacOS/Electron" ]]; then
  mv "${APP_BUNDLE}/Contents/MacOS/Electron" "${APP_BUNDLE}/Contents/MacOS/${APP_NAME}"
fi

# Generate macOS .icns icon from brand 512px PNG
ICON_SRC="$ROOT_DIR/public/assets/img/android-chrome-512x512.png"
ICONSET_DIR="${STAGE_DIR}/Ugram.iconset"
mkdir -p "$ICONSET_DIR"
if [[ -f "$ICON_SRC" ]]; then
  echo "==> Generating Ugram.icns from $ICON_SRC..."
  for size in 16 32 128 256 512; do
    sips -z "$size" "$size" "$ICON_SRC" --out "${ICONSET_DIR}/icon_${size}x${size}.png" >/dev/null
    double=$((size * 2))
    if [[ "$double" -le 512 ]]; then
      sips -z "$double" "$double" "$ICON_SRC" --out "${ICONSET_DIR}/icon_${size}x${size}@2x.png" >/dev/null
    else
      cp "$ICON_SRC" "${ICONSET_DIR}/icon_${size}x${size}@2x.png"
    fi
  done
  iconutil -c icns "$ICONSET_DIR" -o "${APP_BUNDLE}/Contents/Resources/Ugram.icns"
  rm -f "${APP_BUNDLE}/Contents/Resources/electron.icns"
fi

# Populate Contents/Resources/app/
APP_RES_DIR="${APP_BUNDLE}/Contents/Resources/app"
rm -rf "${APP_BUNDLE}/Contents/Resources/default_app.asar" "$APP_RES_DIR"
mkdir -p "${APP_RES_DIR}/electron" "${APP_RES_DIR}/scripts/lib" "${APP_RES_DIR}/scripts/ugram-cli"

node -e "
const pkg = require('./package.json');
const minimal = {
  name: pkg.name,
  version: pkg.version,
  description: pkg.description,
  main: pkg.main,
  bin: pkg.bin,
  license: pkg.license
};
process.stdout.write(JSON.stringify(minimal, null, 2) + '\n');
" > "${APP_RES_DIR}/package.json"

while IFS= read -r file; do
  mkdir -p "${APP_RES_DIR}/$(dirname "$file")"
  cp "$file" "${APP_RES_DIR}/${file}"
done < <(find electron -type f -name '*.js' ! -name '*.test.js' | sort)

cp scripts/ugram-cli.mjs "${APP_RES_DIR}/scripts/ugram-cli.mjs"
chmod +x "${APP_RES_DIR}/scripts/ugram-cli.mjs"
cp scripts/lib/electronControlClient.mjs "${APP_RES_DIR}/scripts/lib/electronControlClient.mjs"
cp scripts/ugram-cli/*.mjs "${APP_RES_DIR}/scripts/ugram-cli/"

cp -R dist "${APP_RES_DIR}/dist"
find "${APP_RES_DIR}/dist" -type f -name '*.map' -delete

# Bundle ws (zero-dependency runtime dep for optional dev-control / CLI socket)
WS_SRC="$(node -e "console.log(require('node:path').dirname(require.resolve('ws/package.json')))")"
if [[ -d "$WS_SRC" ]]; then
  mkdir -p "${APP_RES_DIR}/node_modules/ws"
  cp -R "${WS_SRC}/." "${APP_RES_DIR}/node_modules/ws/"
fi

# Patch Info.plist metadata
PLIST="${APP_BUNDLE}/Contents/Info.plist"
PLIST_BUDDY="/usr/libexec/PlistBuddy"
plist_set() {
  local key="$1"
  local value="$2"
  "$PLIST_BUDDY" -c "Set :${key} ${value}" "$PLIST" 2>/dev/null || \
    "$PLIST_BUDDY" -c "Add :${key} string ${value}" "$PLIST"
}

plist_set "CFBundleName" "$APP_NAME"
plist_set "CFBundleDisplayName" "$APP_NAME"
plist_set "CFBundleExecutable" "$APP_NAME"
plist_set "CFBundleIdentifier" "$BUNDLE_ID"
plist_set "CFBundleShortVersionString" "$VERSION"
plist_set "CFBundleVersion" "${VERSION}.${REV_COUNT}.${SHORT_SHA}"
plist_set "CFBundleIconFile" "Ugram.icns"
plist_set "NSMicrophoneUsageDescription" "Ugram uses the microphone for voice messages and calls."
plist_set "NSCameraUsageDescription" "Ugram uses the camera for video messages and calls."

# Ad-hoc sign the bundle so Apple Silicon macOS runs it cleanly
echo "==> Ad-hoc signing ${APP_NAME}.app..."
codesign --force --deep --sign - "$APP_BUNDLE"

# Create DMG with drag-to-Applications symlink
DMG_ROOT="${STAGE_DIR}/dmg-root"
mkdir -p "$DMG_ROOT"
mv "$APP_BUNDLE" "${DMG_ROOT}/${APP_NAME}.app"
ln -s /Applications "${DMG_ROOT}/Applications"

mkdir -p "$OUT_DIR"
rm -f "$DMG_PATH"
echo "==> Creating compressed DMG at ${DMG_PATH}..."
hdiutil create \
  -volname "$APP_NAME" \
  -srcfolder "$DMG_ROOT" \
  -ov \
  -format UDZO \
  "$DMG_PATH"

ls -lh "$DMG_PATH"
echo "==> Done: ${DMG_PATH}"
