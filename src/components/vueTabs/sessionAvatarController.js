import {HIDDEN_PEER_ID, REPLIES_PEER_ID} from '@appManagers/constants';
import {getPeerAvatarColorByPeer} from '@appManagers/utils/peers/getPeerColorById';
import getPeerPhoto from '@appManagers/utils/peers/getPeerPhoto';
import {getMiddleware} from '@helpers/middleware';
import {pinObjectURL} from '@helpers/objectUrl';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import getAbbreviation from '@lib/richTextProcessor/getAbbreviation';

function getPeerName(peer) {
  return peer?.title || [peer?.first_name, peer?.last_name].filter(Boolean).join(' ');
}

function getInitials(peer) {
  return getAbbreviation(getPeerName(peer)).text;
}

function initialSnapshot(options) {
  return {
    color: undefined,
    error: undefined,
    forum: false,
    hasPhoto: false,
    icon: undefined,
    imageError: false,
    imageUrl: undefined,
    initials: '',
    label: 'Avatar',
    loading: true,
    monoforum: false,
    peerId: options.peerId,
    size: options.size,
    subscribed: false,
    videoError: undefined,
    videoStartTs: 0,
    videoUrl: undefined
  };
}

function createChildMiddlewareHelper(middleware) {
  if(typeof middleware?.create === 'function') {
    return middleware.create();
  }
  if(typeof middleware?.get === 'function') {
    const resolved = middleware.get();
    if(typeof resolved?.create === 'function') {
      return resolved.create();
    }
  }
  return getMiddleware();
}

export function createSessionAvatarController(options, dependencies = {}) {
  const avatarProxy = dependencies.avatarProxy || apiManagerProxy;
  const eventSource = dependencies.eventSource || rootScope;
  const managers = dependencies.managers || rootScope.managers;
  const myId = dependencies.myId ?? rootScope.myId;
  const pin = dependencies.pinObjectURL || pinObjectURL;
  const middlewareHelper = createChildMiddlewareHelper(options.middleware);
  const listeners = new Set();
  const rootListeners = [];
  let disposed = false;
  let generation = 0;
  let unpinVideo;
  let snapshot = initialSnapshot(options);

  function publish(patch) {
    if(disposed)
      return;
    snapshot = {...snapshot, ...patch};
    listeners.forEach((listener) => listener(snapshot));
  }

  function clearVideoPin() {
    unpinVideo?.();
    unpinVideo = undefined;
  }

  function setVideoUrl(url, startTs) {
    clearVideoPin();
    if(url)
      unpinVideo = pin(url);
    publish({videoStartTs: startTs || 0, videoUrl: url});
  }

  function matchesPeer(value) {
    const peerId = value?.peerId ?? value;
    return peerId === options.peerId;
  }

  function listen(name, listener) {
    eventSource.addEventListener(name, listener);
    rootListeners.push([name, listener]);
  }

  async function loadVideo(photo, token, middleware) {
    if(!options.withVideo || !photo?.pFlags?.has_video)
      return;
    try {
      const [url, startTs] = await Promise.all([
        Promise.resolve(avatarProxy.loadAvatar(options.peerId, photo, 'photo_video')),
        managers.appAvatarsManager.getAvatarVideoStartTs(options.peerId, photo, false)
      ]);
      if(token !== generation || !middleware() || !url)
        return;
      setVideoUrl(url, startTs);
    } catch(error) {
      if(token === generation && middleware())
        publish({videoError: error});
    }
  }

  async function refresh() {
    const token = ++generation;
    middlewareHelper.clean();
    const middleware = middlewareHelper.get();
    clearVideoPin();
    snapshot = initialSnapshot(options);

    if(options.savedMessages && options.peerId === myId) {
      publish({icon: options.meAsNotes ? 'mynotes' : 'saved', label: 'Saved Messages', loading: false});
      return;
    }
    if(options.peerId === REPLIES_PEER_ID) {
      publish({icon: 'reply_filled', label: 'Replies', loading: false});
      return;
    }
    if(options.peerId === HIDDEN_PEER_ID) {
      publish({color: 'violet', icon: 'author_hidden', label: 'Hidden Author', loading: false});
      return;
    }

    const peer = options.peer || avatarProxy.getPeer(options.peerId);
    const label = getPeerName(peer) || 'Avatar';
    if(options.peerId?.isUser() && peer?.pFlags?.deleted) {
      publish({color: 'archive', icon: 'deletedaccount', label, loading: false});
      return;
    }

    let photoPeer = peer;
    let monoforum = false;
    if(peer?._ === 'channel' && peer.pFlags?.monoforum && peer.linked_monoforum_id) {
      photoPeer = await managers.appChatsManager.getChat(peer.linked_monoforum_id.toPeerId?.(true));
      if(token !== generation || !middleware())
        return;
      monoforum = !!photoPeer;
    }

    const photo = getPeerPhoto(photoPeer || peer);
    publish({
      color: getPeerAvatarColorByPeer(peer),
      forum: !!peer?.pFlags?.forum,
      hasPhoto: !!photo,
      initials: photo ? '' : getInitials(peer),
      label,
      loading: !!photo,
      monoforum,
      subscribed: !!peer?.subscription_until_date
    });
    if(!photo)
      return;

    try {
      const url = await Promise.resolve(avatarProxy.loadAvatar(options.peerId, photo, 'photo_small'));
      if(token !== generation || !middleware())
        return;
      if(!url)
        throw new Error('Avatar photo returned no URL');
      publish({imageUrl: url, loading: false});
      void loadVideo(photo, token, middleware);
    } catch(error) {
      if(token === generation && middleware())
        publish({error, loading: false});
    }
  }

  function update(nextOptions) {
    options = {...options, ...nextOptions};
    return refresh();
  }

  function imageFailed(error) {
    publish({error: error instanceof Error ? error : new Error('Avatar image failed'), imageError: true});
  }

  function videoFailed(error) {
    clearVideoPin();
    publish({videoError: error instanceof Error ? error : new Error('Avatar video failed'), videoUrl: undefined});
  }

  function dispose() {
    if(disposed)
      return;
    disposed = true;
    generation++;
    clearVideoPin();
    rootListeners.forEach(([name, listener]) => eventSource.removeEventListener(name, listener));
    rootListeners.length = 0;
    listeners.clear();
    middlewareHelper.destroy();
  }

  const refreshMatchingPeer = (value) => {
    if(matchesPeer(value))
      void refresh();
  };
  listen('avatar_update', refreshMatchingPeer);
  listen('peer_title_edit', refreshMatchingPeer);
  listen('peer_full_update', refreshMatchingPeer);

  return {
    dispose,
    getSnapshot: () => snapshot,
    imageFailed,
    refresh,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    update,
    videoFailed
  };
}
