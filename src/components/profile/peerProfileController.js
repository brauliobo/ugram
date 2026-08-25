import {copyTextToClipboard} from '@helpers/clipboard';
import formatUserPhone from '@components/wrappers/formatUserPhone';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import getLinkedCommunityId from '@appManagers/utils/communities/getLinkedCommunityId';
import {getCachedFullPeer, getFullPeerAccessor} from '@stores/fullPeers';
import {getPeer, getPeerAccessor} from '@stores/peers';
import {communitiesStore} from '@stores/communities';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import showMyQrCodePopup from '@components/popups/myQrCode';

function asText(value) {
  if(value === undefined || value === null) return '';
  if(typeof value === 'string') return value;
  return value.textContent || String(value);
}

function peerKey(value) {
  return value?.toString?.() || String(value || '');
}

function isUser(peer, peerId) {
  return peer?._ === 'user' || peerId?.isUser?.();
}

function isSelf(peerId, myId) {
  return peerKey(peerId) === peerKey(myId);
}

function getPeerName(peer) {
  if(!peer) return '';
  if(peer.title) return peer.title;
  return [peer.first_name, peer.last_name].filter(Boolean).join(' ').trim();
}

function getInitials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

function getStatus(peer) {
  if(!peer || peer._ !== 'user') return '';
  if(peer.pFlags?.bot) return 'Bot';
  if(peer.pFlags?.support) return 'Support';
  switch(peer.status?._) {
    case 'userStatusOnline':
      return 'online';
    case 'userStatusRecently':
      return 'last seen recently';
    case 'userStatusLastWeek':
      return 'last seen within a week';
    case 'userStatusLastMonth':
      return 'last seen within a month';
    case 'userStatusOffline': {
      const date = peer.status.was_online;
      if(!date) return 'last seen a long time ago';
      return `last seen ${new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(new Date(date * 1000))}`;
    }
    default:
      return 'last seen a long time ago';
  }
}

function getBirthdayDetails(birthday) {
  if(!birthday) return;
  const date = new Date(Date.UTC(birthday.year || 2000, birthday.month - 1, birthday.day));
  const label = new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'long',
    year: birthday.year ? 'numeric' : undefined,
    timeZone: 'UTC'
  }).format(date);
  let age;
  if(birthday.year) {
    const today = new Date();
    age = today.getUTCFullYear() - birthday.year;
    const beforeBirthday = today.getUTCMonth() + 1 < birthday.month ||
      today.getUTCMonth() + 1 === birthday.month && today.getUTCDate() < birthday.day;
    if(beforeBirthday) age--;
  }
  return {
    age,
    isToday: new Date().getMonth() + 1 === birthday.month && new Date().getDate() === birthday.day,
    label: age === undefined ? label : `${label} (${age} years old)`
  };
}

function getMusicDetails(music) {
  if(!music) return;
  const audio = music.attributes?.find((attribute) => attribute._ === 'documentAttributeAudio');
  const filename = music.attributes?.find((attribute) => attribute._ === 'documentAttributeFilename');
  const performer = asText(audio?.performer);
  const title = asText(audio?.title) || asText(filename?.file_name);
  return {
    performer,
    title,
    label: [performer, title].filter(Boolean).join(' — ')
  };
}

function getPinnedGiftId(gift) {
  return gift?.saved?.msg_id || gift?.saved?.id || gift?.msg_id || gift?.id;
}

function getPinnedGifts(gifts) {
  return (gifts || []).filter((gift) => gift?.saved?.pFlags?.pinned_to_top || gift?.pFlags?.pinned_to_top);
}

function getStoryItems(peerStories) {
  const stories = peerStories?.stories || [];
  return stories.slice(-3).reverse().map((story) => ({
    id: story.id,
    isUnread: story.id > (peerStories.max_read_id || peerStories.maxReadId || 0),
    media: story.media
  }));
}

function createEmptySnapshot(peerId) {
  return {
    about: '',
    birthday: undefined,
    bot: false,
    botInfo: undefined,
    capabilities: {
      addContact: false,
      block: false,
      call: false,
      editContact: false,
      message: false,
      qr: true,
      report: false,
      shareContact: false,
      unblock: false
    },
    commonGroupsCount: 0,
    contactNote: '',
    fullPeer: undefined,
    hasSavedMusic: false,
    isMe: false,
    isTopic: false,
    link: undefined,
    linkedCommunity: undefined,
    loading: true,
    location: '',
    music: undefined,
    muted: false,
    name: '',
    peer: undefined,
    peerId,
    phone: '',
    personalChannel: undefined,
    pinnedGifts: [],
    postsCount: 0,
    status: '',
    stories: [],
    usernames: [],
    username: ''
  };
}

export function createPeerProfileActions({actions = {}, managers = rootScope.managers, peerId, threadId} = {}) {
  const defaults = {
    addContact: (_value, profile) => {
      const peer = profile?.peer;
      const userId = profile?.peerId?.toUserId?.() || profile?.peerId || peerId?.toUserId?.() || peerId;
      return managers.appUsersManager.addContact(
        userId,
        peer?.first_name || '',
        peer?.last_name || '',
        peer?.phone || '',
        false
      );
    },
    copy: (value) => copyTextToClipboard(value),
    qr: () => showMyQrCodePopup(peerId),
    toggleMute: (mute) => managers.appMessagesManager.togglePeerMute({peerId, threadId, mute}),
    block: () => managers.appUsersManager.toggleBlock(peerId, true),
    unblock: () => managers.appUsersManager.toggleBlock(peerId, false)
  };
  return {...defaults, ...actions};
}

export function createPeerProfileController(options, dependencies = {}) {
  const peerId = options.peerId;
  const threadId = options.threadId;
  const myId = dependencies.myId || rootScope.myId;
  const managers = dependencies.managers || rootScope.managers;
  const eventSource = dependencies.eventSource || rootScope;
  const peerSource = dependencies.peerAccessor || getPeerAccessor(peerId);
  const fullPeerSource = dependencies.fullPeerAccessor || getFullPeerAccessor(peerId);
  const actions = createPeerProfileActions({
    actions: options.actions,
    managers,
    peerId,
    threadId
  });
  const listeners = new Set();
  const rootListeners = [];
  let disposed = false;
  let requestVersion = 0;
  let peer = dependencies.peer || peerSource?.() || getPeer(peerId) || apiManagerProxy.getPeer(peerId);
  let fullPeer = dependencies.fullPeer || fullPeerSource?.() || getCachedFullPeer(peerId);
  let muted = false;
  let isContact = false;
  let snapshot = createEmptySnapshot(peerId);
  const hadProfileContainerClass = options.setCollapsedOn?.classList.contains('profile-container');

  function publish(patch) {
    if(disposed) return;
    snapshot = {...snapshot, ...patch};
    listeners.forEach((listener) => listener(snapshot));
  }

  function getLink() {
    if(!peer) return;
    const usernames = getPeerActiveUsernames(peer);
    if(usernames.length) return `t.me/${usernames[0]}`;
    const invite = fullPeer?.exported_invite;
    if(invite?._ === 'chatInviteExported') return invite.link.replace(/^https?:\/\//, '');
  }

  function getLinkedCommunity() {
    const linkedCommunityId = getLinkedCommunityId(peer);
    if(!linkedCommunityId) return;
    const communityPeerId = linkedCommunityId.toPeerId(true);
    const community = getPeer(communityPeerId) || apiManagerProxy.getPeer(communityPeerId);
    const full = communitiesStore.getCommunityFulls()[String(linkedCommunityId)];
    return {
      count: full?.participants_count,
      hidden: !!community?.pFlags?.hidden,
      peerId: communityPeerId,
      title: community?.title || '',
      joined: !community?.pFlags?.left
    };
  }

  function makeSnapshot(loading = snapshot.loading) {
    const user = isUser(peer, peerId);
    const usernames = getPeerActiveUsernames(peer || {});
    const self = isSelf(peerId, myId);
    const birthday = user ? getBirthdayDetails(fullPeer?.birthday) : undefined;
    const music = fullPeer?.saved_music ? getMusicDetails(fullPeer.saved_music) : undefined;
    const isBot = !!peer?.pFlags?.bot;
    const blocked = !!fullPeer?.pFlags?.blocked;
    const canCall = user && !isBot && !!fullPeer?.pFlags?.phone_calls_available && !fullPeer?.pFlags?.phone_calls_private;
    return {
      about: asText(fullPeer?.about),
      birthday,
      bot: isBot,
      botInfo: fullPeer?.bot_info,
      capabilities: {
        addContact: user && !self && !isBot && !isContact,
        block: user && !self && !peer?.pFlags?.support && !blocked,
        call: canCall && typeof actions.call === 'function',
        editContact: user && !self && isContact && typeof actions.edit === 'function',
        message: !self && typeof actions.message === 'function',
        qr: typeof actions.qr === 'function',
        report: !self && !peer?.pFlags?.support && typeof actions.report === 'function',
        shareContact: user && !self && isContact && !!peer?.phone && typeof actions.share === 'function',
        unblock: user && !self && !peer?.pFlags?.support && blocked
      },
      commonGroupsCount: fullPeer?.common_chats_count || 0,
      contactNote: asText(fullPeer?.note),
      fullPeer,
      hasSavedMusic: !!fullPeer?.saved_music,
      isMe: self,
      isTopic: !!(threadId && (peer?.pFlags?.forum || peer?.pFlags?.bot_forum_view)),
      link: getLink(),
      linkedCommunity: getLinkedCommunity(),
      loading,
      location: asText(fullPeer?.business_location?.address || fullPeer?.location?.address),
      music,
      muted,
      name: getPeerName(peer) || getInitials('User'),
      peer,
      peerId,
      phone: user && !self && peer.phone ? formatUserPhone(peer.phone) : '',
      personalChannel: fullPeer?.personal_channel_id ? {
        peerId: fullPeer.personal_channel_id.toPeerId(true),
        title: getPeerName(getPeer(fullPeer.personal_channel_id.toPeerId(true)))
      } : undefined,
      pinnedGifts: snapshot.pinnedGifts,
      postsCount: fullPeer?.stories?.count || fullPeer?.stories?.stories?.length || snapshot.stories.length,
      status: getStatus(peer),
      stories: snapshot.stories,
      usernames,
      username: usernames[0] ? `@${usernames[0]}` : ''
    };
  }

  function updateSnapshot(loading = snapshot.loading) {
    publish(makeSnapshot(loading));
  }

  async function loadExtras(version) {
    const user = isUser(peer, peerId);
    const promises = [];
    if(user && fullPeer?.stargifts_count) {
      promises.push(Promise.resolve(managers.appGiftsManager.getPinnedGifts(peerId)).then((gifts) => {
        if(version !== requestVersion || disposed) return;
        const pinnedGifts = getPinnedGifts(gifts);
        publish({pinnedGifts});
        options.onPinnedGiftsChange?.(gifts);
      }));
    }
    if(user && !isSelf(peerId, myId)) {
      promises.push(Promise.resolve(managers.appStoriesManager.getPeerStories(peerId)).then((peerStories) => {
        if(version !== requestVersion || disposed) return;
        publish({postsCount: peerStories?.stories?.length || 0, stories: getStoryItems(peerStories)});
      }));
    }
    await Promise.all(promises);
  }

  async function refresh() {
    if(disposed) return;
    const version = ++requestVersion;
    peer = peerSource?.() || getPeer(peerId) || apiManagerProxy.getPeer(peerId) || peer;
    fullPeer = fullPeerSource?.() || getCachedFullPeer(peerId) || fullPeer;
    updateSnapshot(true);
    const profilePromise = fullPeer ? Promise.resolve(fullPeer) : managers.appProfileManager?.getProfileByPeerId?.(peerId);
    const [loadedFullPeer, loadedMuted, loadedContact] = await Promise.all([
      profilePromise,
      managers.appNotificationsManager?.isPeerLocalMuted?.({peerId, threadId, respectType: false}),
      isUser(peer, peerId) ? managers.appPeersManager?.isContact?.(peerId) : undefined
    ]);
    if(disposed || version !== requestVersion) return;
    if(loadedFullPeer) fullPeer = loadedFullPeer;
    if(loadedMuted !== undefined) muted = !!loadedMuted;
    if(loadedContact !== undefined) isContact = !!loadedContact;
    updateSnapshot(false);
    await loadExtras(version);
  }

  function listen(name, callback) {
    eventSource.addEventListener(name, callback);
    rootListeners.push([name, callback]);
  }

  const refreshOnEvent = () => void refresh();
  ['avatar_update', 'contacts_update', 'dialog_notify_settings', 'peer_full_update', 'peer_stories', 'privacy_update', 'stories_read', 'user_update'].forEach((name) => listen(name, refreshOnEvent));
  const unsubscribePeer = peerSource?.subscribe?.((nextPeer) => {
    if(nextPeer) peer = nextPeer;
    updateSnapshot(false);
  });
  const unsubscribeFullPeer = fullPeerSource?.subscribe?.((nextFullPeer) => {
    if(nextFullPeer) fullPeer = nextFullPeer;
    updateSnapshot(false);
    void loadExtras(requestVersion);
  });
  if(options.setCollapsedOn) options.setCollapsedOn.classList.add('profile-container');

  function dispose() {
    if(disposed) return;
    disposed = true;
    requestVersion++;
    unsubscribePeer?.();
    unsubscribeFullPeer?.();
    rootListeners.forEach(([name, callback]) => eventSource.removeEventListener(name, callback));
    rootListeners.length = 0;
    listeners.clear();
    if(options.setCollapsedOn && !hadProfileContainerClass) options.setCollapsedOn.classList.remove('profile-container');
  }

  void refresh();

  return {
    dispose,
    getSnapshot: () => snapshot,
    refresh,
    runAction(action, value) {
      if(disposed) return;
      const callback = actions[action];
      if(typeof callback !== 'function') return;
      const result = callback(value, snapshot);
      if(action === 'toggleMute') publish({muted: !!value});
      return result;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}

export {getPinnedGiftId};
