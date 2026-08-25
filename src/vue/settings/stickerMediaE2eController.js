export default function createStickerMediaE2eController(onDispose) {
  let snapshot = {status: 'loading'};
  const listeners = new Set();
  const load = () => {
    snapshot = {status: 'ready', kind: 'image', url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw='};
    listeners.forEach((listener) => listener(snapshot));
    return Promise.resolve(true);
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    loadDocument: load,
    loadSet: load,
    mountLottie: () => Promise.resolve(),
    mediaFailed: () => {},
    dispose() {
      onDispose();
      listeners.clear();
    }
  };
}
