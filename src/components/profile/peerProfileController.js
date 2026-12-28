import {copyTextToClipboard} from '@helpers/clipboard';
import {copyPeerId, copyPhoneNumber, copyTmeLink, copyUsername} from '@helpers/copyContact';
import formatUserPhone from '@components/wrappers/formatUserPhone';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import isCollectibleUsername from '@appManagers/utils/peers/isCollectibleUsername';
import getLinkedCommunityId from '@appManagers/utils/communities/getLinkedCommunityId';
import {appSettings, appSettingsSource} from '@stores/appSettings';
import {getCachedFullPeer, getFullPeerAccessor} from '@stores/fullPeers';
import {getPeer, getPeerAccessor} from '@stores/peers';
import {communitiesStore} from '@stores/communities';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import showMyQrCodePopup from '@components/popups/myQrCode';
import {
  asProfileText,
  getProfileBirthdayDetails,
  getProfileHeaderStyle,
  getProfileInitials,
  getProfileMusicDetails,
  getProfilePeerIdDetails,
  getProfilePeerName,
  getProfilePinnedGifts,
  getProfileStatus,
  getProfileStoryItems,
  isAnonymousPhoneNumber,
  isProfileSelf
} from './profilePresentation';

function isUser(peer, peerId) {
  return peer?._ === 'user' || peerId?.isUser?.();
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
    headerStyle: undefined,
    isAnonymousPhone: false,
    isMe: false,
    isTopic: false,
    link: undefined,
    linkUsername: undefined,
    linkedCommunity: undefined,
    loading: true,
    location: '',
    music: undefined,
    muted: false,
    name: '',
    peer: undefined,
    peerId,
    peerIdDisplay: undefined,
    phone: '',
    rawPhone: '',
    personalChannel: undefined,
    pinnedGifts: [],
    postsCount: 0,
    recommendedBots: [],
    recommendedBotsCount: 0,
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
    copyPeerId: (id) => copyPeerId(id),
    openPhone: (_value, profile) => {
      const formatted = profile?.phone;
      if(!formatted) return;
      const fallback = () => copyPhoneNumber(formatted);
      if(profile?.isAnonymousPhone && profile?.rawPhone) {
        return import('@components/popups/collectibleInfo').then(({default: showCollectibleInfoPopup}) =>
          showCollectibleInfoPopup({peerId: profile.peerId || peerId, phone: profile.rawPhone, onFail: fallback})
        );
      }
      fallback();
    },
    openUsername: (value, profile) => {
      const username = String(value || '').replace(/^@/, '');
      if(!username) return;
      const fallback = () => copyUsername(username);
      if(isCollectibleUsername(profile?.peer, username)) {
        return import('@components/popups/collectibleInfo').then(({default: showCollectibleInfoPopup}) =>
          showCollectibleInfoPopup({peerId: profile.peerId || peerId, username, onFail: fallback})
        );
      }
      fallback();
    },
    openLink: (_value, profile) => {
      if(!profile?.link) return;
      const fallback = () => copyTmeLink(profile.link.replace(/^t\.me\//, ''));
      if(!profile.isTopic && profile.linkUsername && isCollectibleUsername(profile.peer, profile.linkUsername)) {
        return import('@components/popups/collectibleInfo').then(({default: showCollectibleInfoPopup}) =>
          showCollectibleInfoPopup({peerId: profile.peerId || peerId, username: profile.linkUsername, onFail: fallback})
        );
      }
      fallback();
    },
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
    const self = isProfileSelf(peerId, myId);
    const birthday = user ? getProfileBirthdayDetails(fullPeer?.birthday) : undefined;
    const music = fullPeer?.saved_music ? getProfileMusicDetails(fullPeer.saved_music) : undefined;
    const isBot = !!peer?.pFlags?.bot;
    const blocked = !!fullPeer?.pFlags?.blocked;
    const canCall = user && !isBot && !!fullPeer?.pFlags?.phone_calls_available && !fullPeer?.pFlags?.phone_calls_private;
    const isTopic = !!(threadId && (peer?.pFlags?.forum || peer?.pFlags?.bot_forum_view));
    const rawPhone = user && !self && peer?.phone ? String(peer.phone) : '';
    const isAnonymousPhone = isAnonymousPhoneNumber(rawPhone);
    const linkUsername = !user && usernames.length ? usernames[0] : undefined;
    return {
      about: asProfileText(fullPeer?.about),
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
      contactNote: asProfileText(fullPeer?.note),
      fullPeer,
      hasSavedMusic: !!fullPeer?.saved_music,
      headerStyle: getProfileHeaderStyle(peer),
      isAnonymousPhone,
      isMe: self,
      isTopic,
      link: getLink(),
      linkUsername,
      linkedCommunity: getLinkedCommunity(),
      loading,
      location: asProfileText(fullPeer?.business_location?.address || fullPeer?.location?.address),
      music,
      muted,
      name: getProfilePeerName(peer) || getProfileInitials('User'),
      peer,
      peerId,
      peerIdDisplay: getProfilePeerIdDetails(peerId, peer, fullPeer, {
        showPeerIds: !!appSettings?.showPeerIds,
        isTopic
      }),
      phone: rawPhone ? formatUserPhone(rawPhone) : '',
      rawPhone,
      personalChannel: fullPeer?.personal_channel_id ? {
        peerId: fullPeer.personal_channel_id.toPeerId(true),
        title: getProfilePeerName(getPeer(fullPeer.personal_channel_id.toPeerId(true)))
      } : undefined,
      pinnedGifts: snapshot.pinnedGifts,
      postsCount: fullPeer?.stories?.count || fullPeer?.stories?.stories?.length || snapshot.stories.length,
      recommendedBots: snapshot.recommendedBots,
      recommendedBotsCount: snapshot.recommendedBotsCount,
      status: getProfileStatus(peer),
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
        const pinnedGifts = getProfilePinnedGifts(gifts);
        publish({pinnedGifts});
        options.onPinnedGiftsChange?.(gifts);
      }));
    }
    if(user && !isProfileSelf(peerId, myId)) {
      promises.push(Promise.resolve(managers.appStoriesManager.getPeerStories(peerId)).then((peerStories) => {
        if(version !== requestVersion || disposed) return;
        publish({postsCount: peerStories?.stories?.length || 0, stories: getProfileStoryItems(peerStories)});
      }));
    }
    if(user && peer?.pFlags?.bot && managers.appBotsManager?.getBotRecommendations) {
      promises.push(Promise.resolve(managers.appBotsManager.getBotRecommendations(peerId)).then((recommendations) => {
        if(version !== requestVersion || disposed) return;
        publish({
          recommendedBots: recommendations?.users || [],
          recommendedBotsCount: recommendations?.count || 0
        });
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
  listen('bot_recommendations_update', (update) => {
    const botUserId = peerId?.toUserId?.() || peerId;
    if(String(update?.botId) !== String(botUserId)) return;
    publish({
      recommendedBots: update.users || [],
      recommendedBotsCount: update.count || 0
    });
  });
  const unsubscribePeer = peerSource?.subscribe?.((nextPeer) => {
    if(nextPeer) peer = nextPeer;
    updateSnapshot(false);
  });
  const unsubscribeFullPeer = fullPeerSource?.subscribe?.((nextFullPeer) => {
    if(nextFullPeer) fullPeer = nextFullPeer;
    updateSnapshot(false);
    void loadExtras(requestVersion);
  });
  const unsubscribeSettings = appSettingsSource.subscribe(() => {
    updateSnapshot(snapshot.loading);
  });
  if(options.setCollapsedOn) options.setCollapsedOn.classList.add('profile-container');

  function dispose() {
    if(disposed) return;
    disposed = true;
    requestVersion++;
    unsubscribePeer?.();
    unsubscribeFullPeer?.();
    unsubscribeSettings?.();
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
