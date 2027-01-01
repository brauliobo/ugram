export const pagesBase = 'https://brauliobo.github.io/ugram/';
export const androidWorker = 'sw-android.js';
export const androidUpdatePath = '__android_update';

export function isAndroidHost() {
  return !!window.__ugramAndroidBridge && ['localhost', '127.0.0.1'].includes(location.hostname);
}

export function isNewerBuild(current, next) {
  return /^[0-9a-f]{7,40}$/i.test(next.commit) && next.commit !== current.commit &&
    Date.parse(next.builtAt) > Date.parse(current.builtAt);
}

const buildPath = /^(?:(?:assets|changelogs)\/(?:[\w@ -]+\/)*)?[\w@-][\w@. -]*$/;
const buildExtension = /\.(?:html|m?js|css|wasm|woff2?|ttf|png|jpe?g|gif|ico|svg|mp3|json|webmanifest|xml|glsl|md)$/;
const excluded = new Set(['404.html', 'version.json', 'android-assets.json', androidWorker]);

export function isBuildAsset(file) {
  return file === 'version' || (buildPath.test(file) && buildExtension.test(file) && !excluded.has(file));
}
