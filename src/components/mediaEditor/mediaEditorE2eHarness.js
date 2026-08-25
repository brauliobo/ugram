import {openMediaEditorFromMediaRaw} from '@components/mediaEditor';

function createSource() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  const context = canvas.getContext('2d');
  const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, '#168acd');
  gradient.addColorStop(1, '#ef4b5f');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

export function mountMediaEditorE2E() {
  let active;
  let direction = document.documentElement.dir;
  const calls = [];
  const mediaSrc = createSource();
  const managers = {
    appStickersManager: {
      getAllStickers: async() => ({sets: []}),
      getRecentStickersStickers: async() => [],
      getStickerSet: async() => ({documents: []}),
      searchStickers: async() => []
    }
  };

  function open({resultKind = 'image', rtl = false} = {}) {
    active?.unmount();
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    active = openMediaEditorFromMediaRaw({
      canFinishWithoutChanges: true,
      canImageResultInGIF: resultKind === 'gif',
      createFinalResult: async() => ({isVideo: resultKind !== 'image'}),
      getMediaBlob: async() => fetch(mediaSrc).then(response => response.blob()),
      managers,
      mediaSrc,
      mediaType: 'image',
      onClose: hasVideo => calls.push(`close:${hasVideo}`),
      onEditFinish: result => calls.push(`finish:${result.isVideo}`)
    });
    return active;
  }

  const state = {
    calls,
    open,
    destroy() {
      active?.unmount();
      active = undefined;
      document.documentElement.dir = direction;
      delete window.__mediaEditorE2E;
    }
  };
  window.__mediaEditorE2E = state;
  return state;
}
