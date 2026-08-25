import appDownloadManager from '@lib/appDownloadManager';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import {rgbIntToHex} from '@helpers/color';

function asText(value) {
  if(value === undefined || value === null) return '';
  if(typeof value === 'string') return value;
  return value.textContent || String(value);
}

function peerName(peer) {
  return peer?.title || [peer?.first_name, peer?.last_name].filter(Boolean).join(' ').trim() || 'Profile';
}

function normalizeTarget(target) {
  const item = target?.item || target;
  if(!item) return;
  if(item.photo || item.photoId || item.id) {
    return {
      photo: item.photo || (item._ === 'photo' ? item : undefined),
      photoId: item.photoId || item.id,
      element: target?.element
    };
  }
}

function giftDocument(gift) {
  return gift?.sticker ||
    gift?.collectibleAttributes?.model?.document ||
    gift?.raw?.sticker;
}

function giftDetails(gift) {
  const attributes = gift?.collectibleAttributes;
  const backdrop = attributes?.backdrop;
  return {
    backdropStyle: backdrop ? {
      '--profile-gift-edge': rgbIntToHex(backdrop.edge_color),
      '--profile-gift-center': rgbIntToHex(backdrop.center_color)
    } : undefined,
    message: asText(gift?.saved?.message),
    model: asText(attributes?.model?.name),
    pattern: asText(attributes?.pattern?.name),
    backdrop: asText(backdrop?.name),
    title: asText(gift?.raw?.title) || asText(gift?.title) || 'Star Gift'
  };
}

function initialSnapshot(options) {
  return {
    avatarLabel: '',
    avatarPosition: '',
    avatarUrl: undefined,
    error: undefined,
    gift: undefined,
    giftDetails: undefined,
    giftUrl: undefined,
    hasNext: false,
    hasPrevious: false,
    kind: options.kind,
    loading: true,
    title: options.kind === 'gift' ? 'Star Gift' : 'Profile'
  };
}

export function createProfileDetailViewerController(options = {}, dependencies = {}) {
  const managers = dependencies.managers || rootScope.managers;
  const downloadManager = dependencies.downloadManager || appDownloadManager;
  const getPeer = dependencies.getPeer || ((peerId) => apiManagerProxy.getPeer(peerId));
  const listeners = new Set();
  let disposed = false;
  let requestVersion = 0;
  let snapshot = initialSnapshot(options);
  let avatarItems = [];
  let avatarIndex = 0;

  function publish(patch) {
    if(disposed) return;
    snapshot = {...snapshot, ...patch};
    listeners.forEach((listener) => listener(snapshot));
  }

  async function resolvePhoto(item) {
    if(item?.photo?._ === 'photo') return item.photo;
    if(item?.photoId && managers?.appPhotosManager?.getPhoto) {
      return managers.appPhotosManager.getPhoto(item.photoId);
    }
    return managers?.appProfileManager?.getFullPhoto?.(options.peerId);
  }

  async function loadAvatarItem(version) {
    const item = avatarItems[avatarIndex];
    const photo = await resolvePhoto(item);
    if(disposed || version !== requestVersion) return;
    if(!photo) {
      publish({error: new Error('Profile photo is unavailable'), loading: false});
      return;
    }
    let url;
    try {
      url = await downloadManager.downloadMediaURL({media: photo});
    } catch(error) {
      if(disposed || version !== requestVersion) return;
      publish({error, loading: false});
      return;
    }
    if(disposed || version !== requestVersion) return;
    const peer = getPeer(options.peerId);
    publish({
      avatarLabel: peerName(peer),
      avatarPosition: avatarItems.length > 1 ? `${avatarIndex + 1} of ${avatarItems.length}` : '',
      avatarUrl: url,
      error: undefined,
      hasNext: avatarIndex < avatarItems.length - 1,
      hasPrevious: avatarIndex > 0,
      loading: false,
      title: peerName(peer)
    });
  }

  async function loadAvatar() {
    const version = ++requestVersion;
    publish({loading: true, error: undefined});
    const initial = normalizeTarget(options.photo || options.photoId ? {
      photo: options.photo,
      photoId: options.photoId
    } : undefined);
    avatarItems = (options.targets || []).map(normalizeTarget).filter(Boolean);
    if(initial && !avatarItems.some((item) => item.photoId === initial.photoId)) avatarItems.push(initial);
    if(!avatarItems.length) {
      avatarItems = [{photo: options.photo, photoId: options.photoId}];
    }
    avatarIndex = Math.max(0, avatarItems.findIndex((item) => item.photoId === options.photoId));
    if(avatarIndex === -1) avatarIndex = 0;
    if(avatarItems.length === 1 && options.peerId?.isUser && options.peerId.isUser() && managers?.appPhotosManager?.getUserPhotos) {
      const result = await managers.appPhotosManager.getUserPhotos(options.peerId.toUserId(), '0', 20);
      if(disposed || version !== requestVersion) return;
      const ids = result?.photos || [];
      const loaded = ids.map((photoId) => normalizeTarget({photoId})).filter(Boolean);
      if(loaded.length) {
        avatarItems = loaded;
        avatarIndex = Math.max(0, avatarItems.findIndex((item) => item.photoId === options.photoId));
        if(avatarIndex === -1) avatarIndex = 0;
      }
    }
    await loadAvatarItem(version);
  }

  async function loadGift() {
    const version = ++requestVersion;
    const details = giftDetails(options.gift);
    publish({gift: options.gift, giftDetails: details, loading: true, title: details.title});
    const document = giftDocument(options.gift);
    let url;
    try {
      url = document ? await downloadManager.downloadMediaURL({media: document}) : undefined;
    } catch(error) {
      if(disposed || version !== requestVersion) return;
      publish({error, loading: false});
      return;
    }
    if(disposed || version !== requestVersion) return;
    publish({giftUrl: url, loading: false, error: undefined});
  }

  function refresh() {
    return options.kind === 'gift' ? loadGift() : loadAvatar();
  }

  function close() {
    if(disposed) return;
    options.onClose?.();
  }

  function move(delta) {
    if(options.kind !== 'avatar') return;
    const nextIndex = avatarIndex + delta;
    if(nextIndex < 0 || nextIndex >= avatarItems.length) return;
    avatarIndex = nextIndex;
    void loadAvatarItem(++requestVersion);
  }

  function handleKeydown(event) {
    if(event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if(event.key === 'ArrowLeft') {
      event.preventDefault();
      move(-1);
    } else if(event.key === 'ArrowRight') {
      event.preventDefault();
      move(1);
    }
  }

  function dispose() {
    if(disposed) return;
    disposed = true;
    requestVersion++;
    listeners.clear();
  }

  return {
    close,
    dispose,
    getSnapshot: () => snapshot,
    handleKeydown,
    move,
    refresh,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}
