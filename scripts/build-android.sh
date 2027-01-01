#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
DIST_DIR="$ROOT_DIR/dist"
ASSETS_WWW="$ANDROID_DIR/app/src/main/assets/www"
ICON_SRC="$ROOT_DIR/public/assets/img"
RES_DIR="$ANDROID_DIR/app/src/main/res"

if [ -z "${JAVA_HOME:-}" ] && [ -d "/usr/lib/jvm/java-21-openjdk" ]; then
  export JAVA_HOME="/usr/lib/jvm/java-21-openjdk"
fi

if [ -z "${ANDROID_HOME:-}" ] && [ -d "$HOME/Android/Sdk" ]; then
  export ANDROID_HOME="$HOME/Android/Sdk"
fi

export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"

if [ ! -f "$DIST_DIR/index.html" ] || [ ! -f "$DIST_DIR/sw-android.js" ] || [ ! -f "$DIST_DIR/android-assets.json" ]; then
  echo "[build-android] Incomplete web build; running read-only web build..."
  (cd "$ROOT_DIR" && NO_SOURCEMAP=1 pnpm run build)
fi

echo "[build-android] Syncing dist/ -> android/app/src/main/assets/www..."
mkdir -p "$ASSETS_WWW"
if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete "$DIST_DIR/" "$ASSETS_WWW/"
else
  rm -rf "$ASSETS_WWW"
  mkdir -p "$ASSETS_WWW"
  cp -a "$DIST_DIR/." "$ASSETS_WWW/"
fi

echo "[build-android] Syncing Ugram launcher icons..."
declare -A ICON_MAP=(
  ["mipmap-mdpi"]="android-chrome-48x48.png"
  ["mipmap-hdpi"]="android-chrome-72x72.png"
  ["mipmap-xhdpi"]="android-chrome-96x96.png"
  ["mipmap-xxhdpi"]="android-chrome-144x144.png"
  ["mipmap-xxxhdpi"]="android-chrome-192x192.png"
)
for density in "${!ICON_MAP[@]}"; do
  src_file="$ICON_SRC/${ICON_MAP[$density]}"
  if [ -f "$src_file" ]; then
    mkdir -p "$RES_DIR/$density"
    cp -f "$src_file" "$RES_DIR/$density/ic_launcher.png"
    cp -f "$src_file" "$RES_DIR/$density/ic_launcher_round.png"
  fi
done

echo "[build-android] Building debug APK with JAVA_HOME=$JAVA_HOME ANDROID_HOME=$ANDROID_HOME..."
cd "$ANDROID_DIR"
./gradlew assembleDebug --no-daemon

APK_SRC="$ANDROID_DIR/app/build/outputs/apk/debug/app-debug.apk"
APK_DST="$ANDROID_DIR/ugram-android-debug.apk"

if [ ! -f "$APK_SRC" ]; then
  echo "[build-android] ERROR: Expected APK not found at $APK_SRC" >&2
  exit 1
fi

cp -f "$APK_SRC" "$APK_DST"
echo "[build-android] Built APK:"
ls -lh "$APK_SRC" "$APK_DST"
