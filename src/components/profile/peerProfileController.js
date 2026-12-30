import {copyTextToClipboard} from '@helpers/clipboard';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import {copyPeerId, copyPhoneNumber, copyTmeLink, copyUsername} from '@helpers/copyContact';
import {
  isDeletedOrEmptyPeer,
  isDeletedOrUnavailableError
} from '@helpers/isDeletedOrUnavailableError';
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
import {getUserProfileDialogMoreActions} from './userProfileDialogController';
import {
  SHARED_MEDIA_COUNTER_FILTERS,
  asProfileText,
  buildChatManagementSummary,
  buildProfileHeaderActions,
  buildSharedMediaCounterRows,
  extractSharedMediaCounterMap,
  getProfileBirthdayDetails,
  getProfileBusinessWorkHours,
  getProfileHeaderStyle,
  getProfileInitials,
  getProfileMusicDetails,
  getProfilePeerIdPresentation,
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

function getPeerIdIsUser(targetPeerId, currentPeer) {
  if(typeof targetPeerId?.isUser === 'function') return targetPeerId.isUser();
  if(typeof targetPeerId === 'number') return targetPeerId > 0;
  if(currentPeer?._) return currentPeer._ === 'user';
  return undefined;
}

function getTargetUserId(targetPeerId) {
  if(typeof targetPeerId?.toUserId === 'function') return targetPeerId.toUserId();
  if(typeof targetPeerId === 'number' && targetPeerId > 0) return targetPeerId;
  return undefined;
}

function getTargetChatId(targetPeerId) {
  if(typeof targetPeerId?.toChatId === 'function') return targetPeerId.toChatId();
  if(typeof targetPeerId === 'number' && targetPeerId < 0) return Math.abs(targetPeerId);
  return undefined;
}

export function matchesProfilePeerId(targetPeerId, candidatePeerId, currentPeer) {
  if(candidatePeerId === undefined || candidatePeerId === null) return false;
  if(candidatePeerId === targetPeerId) return true;
  if(String(candidatePeerId) === String(targetPeerId)) return true;
  const targetIsUser = getPeerIdIsUser(targetPeerId, currentPeer);
  const candidateIsUser = getPeerIdIsUser(candidatePeerId);
  if(targetIsUser !== undefined && candidateIsUser !== undefined && targetIsUser !== candidateIsUser) {
    return false;
  }
  if(targetIsUser) {
    const targetId = getTargetUserId(targetPeerId);
    const candidateId = getTargetUserId(candidatePeerId);
    return targetId !== undefined && candidateId !== undefined && String(targetId) === String(candidateId);
  }
  if(targetIsUser === false) {
    const targetId = getTargetChatId(targetPeerId);
    const candidateId = getTargetChatId(candidatePeerId);
    return targetId !== undefined && candidateId !== undefined && String(targetId) === String(candidateId);
  }
  return false;
}

const RELEVANT_PROFILE_SETTINGS_KEYS = new Set(['showPeerIds', 'timeFormat', 'ugram']);

export function isRelevantProfileSettingsUpdate(update) {
  const keys = update?.keys;
  if(!Array.isArray(keys) || !keys.length) return true;
  return RELEVANT_PROFILE_SETTINGS_KEYS.has(keys[0]);
}

export function matchesProfilePeerEvent(eventName, payload, {currentPeer, myId, peerId}) {
  if(eventName === 'chat_update') {
    if(getPeerIdIsUser(peerId, currentPeer) !== false) return false;
    const chatId = payload?.chatId ?? payload;
    const targetChatId = getTargetChatId(peerId);
    return chatId !== undefined && targetChatId !== undefined && String(chatId) === String(targetChatId);
  }
  if(eventName === 'user_update' || eventName === 'contacts_update') {
    if(getPeerIdIsUser(peerId, currentPeer) === false) return false;
    const userId = payload?.userId ?? payload;
    const targetUserId = getTargetUserId(peerId);
    return userId !== undefined && targetUserId !== undefined && String(userId) === String(targetUserId);
  }
  if(eventName === 'dialog_notify_settings') {
    return matchesProfilePeerId(peerId, payload?.peerId, currentPeer);
  }
  if(
    eventName === 'avatar_update' ||
    eventName === 'peer_full_update' ||
    eventName === 'peer_stories' ||
    eventName === 'stories_read'
  ) {
    return matchesProfilePeerId(peerId, payload?.peerId ?? payload, currentPeer);
  }
  if(eventName === 'privacy_update') {
    if(payload?.peerId !== undefined) {
      return matchesProfilePeerId(peerId, payload.peerId, currentPeer);
    }
    if(isProfileSelf(peerId, myId)) return true;
    if(getPeerIdIsUser(peerId, currentPeer) === false) return false;
    const targetUserId = getTargetUserId(peerId);
    return targetUserId !== undefined && !!payload?.rules?.some((rule) => (
      Array.isArray(rule?.users) && rule.users.some((id) => String(id) === String(targetUserId))
    ));
  }
  return false;
}

export function buildPeerProfileMoreItems(capabilities = {}) {
  const items = getUserProfileDialogMoreActions()
    .filter((item) => capabilities[item.capability])
    .map((item) => ({action: item.action, icon: item.icon, label: item.text}));
  if(capabilities.openChannel) items.unshift({action: 'message', icon: 'message', label: 'Open'});
  if(capabilities.addContact) items.unshift({action: 'addContact', icon: 'adduser', label: 'AddContact'});
  if(capabilities.qr) items.push({action: 'qr', icon: 'qr', label: 'QRCode.Title'});
  if(capabilities.block || capabilities.unblock) items.push({
    action: capabilities.block ? 'block' : 'unblock',
    icon: capabilities.block ? 'lock' : 'lockoff',
    label: capabilities.block ? 'BlockUser' : 'Unblock'
  });
  return items;
}

function createEmptySnapshot(peerId) {
  return {
    about: '',
    birthday: undefined,
    bot: false,
    botInfo: undefined,
    businessWorkHours: undefined,
    capabilities: {
      addContact: false,
      block: false,
      call: false,
      discuss: false,
      editContact: false,
      manage: false,
      message: false,
      qr: true,
      report: false,
      shareContact: false,
      unblock: false
    },
    chatManagement: undefined,
    commonGroupsCount: 0,
    contactNote: '',
    error: undefined,
    fullPeer: undefined,
    hasSavedMusic: false,
    headerActions: [],
    headerStyle: undefined,
    isAnonymousPhone: false,
    isDeleted: false,
    isMe: false,
    isTopic: false,
    link: undefined,
    linkUsername: undefined,
    linkedCommunity: undefined,
    loading: true,
    location: '',
    moreItems: [],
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
    sharedMediaCounters: {},
    sharedMediaRows: [],
    status: '',
    stories: [],
    unavailable: false,
    usernames: [],
    username: ''
  };
}

export function createPeerProfileActions({actions = {}, managers = rootScope.managers, peerId, threadId} = {}) {
  const openCollectibleInfo = (profile, fallback, details) =>
    import('@components/popups/collectibleInfo').then(({default: showCollectibleInfoPopup}) =>
      showCollectibleInfoPopup({peerId: profile.peerId || peerId, ...details, onFail: fallback})
    );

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
    leaveChat: () => {
      if(!peerId?.isAnyChat?.()) return;
      return managers.appChatsManager?.leave?.(peerId.toChatId());
    },
    location: (value) => value ? copyTextToClipboard(value) : undefined,
    manage: (_value, profile) => {
      const targetPeerId = profile?.peerId || peerId;
      if(!targetPeerId?.isAnyChat?.()) return;
      return import('./editPeerModalMount').then(({openEditPeerModal}) =>
        openEditPeerModal({chatId: targetPeerId.toChatId()})
      );
    },
    openBotPrivacy: (botInfo) => {
      const url = botInfo?.privacy_policy_url;
      if(url) {
        safeWindowOpen(url);
      }
    },
    openDiscussion: (_value, profile) => {
      const linkedChatId = profile?.fullPeer?.linked_chat_id;
      if(!linkedChatId) return;
      const targetPeerId = linkedChatId.toPeerId ? linkedChatId.toPeerId(true) : -Math.abs(Number(linkedChatId));
      return import('@lib/appImManager').then(({default: appImManager}) =>
        appImManager.setInnerPeer({peerId: targetPeerId})
      );
    },
    openPhone: (_value, profile) => {
      const formatted = profile?.phone;
      if(!formatted) return;
      const fallback = () => copyPhoneNumber(formatted);
      if(profile?.isAnonymousPhone && profile?.rawPhone) {
        return openCollectibleInfo(profile, fallback, {phone: profile.rawPhone});
      }
      fallback();
    },
    openUsername: (value, profile) => {
      const username = String(value || '').replace(/^@/, '');
      if(!username) return;
      const fallback = () => copyUsername(username);
      if(isCollectibleUsername(profile?.peer, username)) {
        return openCollectibleInfo(profile, fallback, {username});
      }
      fallback();
    },
    openLink: (_value, profile) => {
      if(!profile?.link) return;
      const fallback = () => copyTmeLink(profile.link.replace(/^t\.me\//, ''));
      if(!profile.isTopic && profile.linkUsername && isCollectibleUsername(profile.peer, profile.linkUsername)) {
        return openCollectibleInfo(profile, fallback, {username: profile.linkUsername});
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
  let hasLoaded = false;
  let inFlightRefreshVersion = 0;
  let requestVersion = 0;
  let peer = dependencies.peer || peerSource?.() || getPeer(peerId) || apiManagerProxy.getPeer(peerId);
  let fullPeer = dependencies.fullPeer || fullPeerSource?.() || getCachedFullPeer(peerId);
  let muted = false;
  let isContact = false;
  let loadError;
  let unavailable = false;
  let sharedMediaCounters = {...(options.initialSharedMediaCounters || {})};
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
    const peerDeleted = isDeletedOrEmptyPeer(peer);
    const isDeleted = peerDeleted || unavailable;
    const isUnavailable = isDeleted;
    const usernames = isUnavailable ? [] : getPeerActiveUsernames(peer || {});
    const self = isProfileSelf(peerId, myId);
    const birthday = !isUnavailable && user ? getProfileBirthdayDetails(fullPeer?.birthday) : undefined;
    const businessWorkHours = !isUnavailable && user ? getProfileBusinessWorkHours(fullPeer?.business_work_hours) : undefined;
    const music = !isUnavailable && fullPeer?.saved_music ? getProfileMusicDetails(fullPeer.saved_music) : undefined;
    const isBot = !isUnavailable && !!peer?.pFlags?.bot;
    const blocked = !isUnavailable && !!fullPeer?.pFlags?.blocked;
    const canCall = !isUnavailable && user && !isBot && !!fullPeer?.pFlags?.phone_calls_available && !fullPeer?.pFlags?.phone_calls_private;
    const isTopic = !isUnavailable && !!(threadId && (peer?.pFlags?.forum || peer?.pFlags?.bot_forum_view));
    const rawPhone = !isUnavailable && user && !self && peer?.phone ? String(peer.phone) : '';
    const isAnonymousPhone = isAnonymousPhoneNumber(rawPhone);
    const linkUsername = !isUnavailable && !user && usernames.length ? usernames[0] : undefined;
    const link = isUnavailable ? undefined : getLink();
    const chatManagement = isUnavailable ? undefined : buildChatManagementSummary(peer, fullPeer);
    const resolvedName = getProfilePeerName(peer);
    const capabilities = isUnavailable ? {
      addContact: false,
      block: false,
      call: false,
      discuss: false,
      editContact: false,
      manage: false,
      message: false,
      qr: false,
      report: false,
      shareContact: false,
      unblock: false
    } : {
      addContact: user && !self && !isBot && !isContact,
      block: user && !self && !peer?.pFlags?.support && !blocked,
      call: canCall && typeof actions.call === 'function',
      discuss: !user && !!fullPeer?.linked_chat_id && typeof actions.openDiscussion === 'function',
      editContact: user && !self && isContact && typeof actions.edit === 'function',
      manage: !user && !!chatManagement?.canManage && typeof actions.manage === 'function',
      message: !self && typeof actions.message === 'function',
      openChannel: !user && !!chatManagement?.isBroadcast && typeof actions.message === 'function',
      qr: typeof actions.qr === 'function',
      report: !self && !peer?.pFlags?.support && typeof actions.report === 'function',
      shareContact: user && !self && isContact && !!peer?.phone && typeof actions.share === 'function',
      unblock: user && !self && !peer?.pFlags?.support && blocked
    };
    const moreItems = isUnavailable ? [] : buildPeerProfileMoreItems(capabilities);
    const headerActions = isUnavailable ? [] : buildProfileHeaderActions({
      capabilities,
      chatManagement,
      error: loadError,
      fullPeer,
      isDeleted,
      link,
      moreItems,
      muted,
      peer,
      unavailable: isUnavailable
    });
    return {
      about: isUnavailable ? '' : asProfileText(fullPeer?.about),
      birthday,
      bot: isBot,
      botInfo: isUnavailable ? undefined : fullPeer?.bot_info,
      businessWorkHours,
      capabilities,
      chatManagement,
      commonGroupsCount: isUnavailable ? 0 : (fullPeer?.common_chats_count || 0),
      contactNote: isUnavailable ? '' : asProfileText(fullPeer?.note),
      error: isUnavailable ? undefined : loadError,
      fullPeer: isUnavailable ? undefined : fullPeer,
      hasSavedMusic: !isUnavailable && !!fullPeer?.saved_music,
      headerActions,
      headerStyle: isUnavailable ? undefined : getProfileHeaderStyle(peer),
      isAnonymousPhone,
      isDeleted,
      isMe: self,
      isTopic,
      link,
      linkUsername,
      linkedCommunity: isUnavailable ? undefined : getLinkedCommunity(),
      loading,
      location: isUnavailable ? '' : asProfileText(fullPeer?.business_location?.address || fullPeer?.location?.address),
      moreItems,
      music,
      muted,
      name: resolvedName || (isUnavailable || loadError ? '' : getProfileInitials('User')),
      peer,
      peerId,
      peerIdDisplay: isUnavailable ? undefined : getProfilePeerIdPresentation(peerId, peer, fullPeer, {
        showPeerIds: !!appSettings?.showPeerIds,
        isTopic
      }),
      phone: rawPhone ? formatUserPhone(rawPhone) : '',
      rawPhone,
      personalChannel: !isUnavailable && fullPeer?.personal_channel_id ? {
        peerId: fullPeer.personal_channel_id.toPeerId(true),
        title: getProfilePeerName(getPeer(fullPeer.personal_channel_id.toPeerId(true)))
      } : undefined,
      pinnedGifts: isUnavailable ? [] : snapshot.pinnedGifts,
      postsCount: isUnavailable ? 0 : (fullPeer?.stories?.count || fullPeer?.stories?.stories?.length || snapshot.stories.length),
      recommendedBots: isUnavailable ? [] : snapshot.recommendedBots,
      recommendedBotsCount: isUnavailable ? 0 : snapshot.recommendedBotsCount,
      sharedMediaCounters: isUnavailable ? {} : {...sharedMediaCounters},
      sharedMediaRows: isUnavailable ? [] : buildSharedMediaCounterRows(sharedMediaCounters),
      status: isUnavailable ? '' : getProfileStatus(peer, fullPeer),
      stories: isUnavailable ? [] : snapshot.stories,
      unavailable: isUnavailable,
      usernames,
      username: usernames[0] ? `@${usernames[0]}` : ''
    };
  }

  function updateSnapshot(loading = snapshot.loading) {
    publish(makeSnapshot(loading));
  }

  function setSharedMediaCounters(partialCounters) {
    if(disposed || !partialCounters) return;
    sharedMediaCounters = {...sharedMediaCounters, ...partialCounters};
    publish({
      sharedMediaCounters: {...sharedMediaCounters},
      sharedMediaRows: snapshot.unavailable ? [] : buildSharedMediaCounterRows(sharedMediaCounters)
    });
  }

  async function loadExtras(version) {
    if(disposed || unavailable || isDeletedOrEmptyPeer(peer)) return;
    const user = isUser(peer, peerId);
    const promises = [];
    if(user && fullPeer?.stargifts_count && managers.appGiftsManager?.getPinnedGifts) {
      promises.push(Promise.resolve().then(() => managers.appGiftsManager.getPinnedGifts(peerId)).then((gifts) => {
        if(version !== requestVersion || disposed) return;
        const pinnedGifts = getProfilePinnedGifts(gifts);
        publish({pinnedGifts});
        options.onPinnedGiftsChange?.(gifts);
      }).catch(() => {}));
    }
    if(user && !isProfileSelf(peerId, myId) && managers.appStoriesManager?.getPeerStories) {
      promises.push(Promise.resolve().then(() => managers.appStoriesManager.getPeerStories(peerId)).then((peerStories) => {
        if(version !== requestVersion || disposed) return;
        publish({postsCount: peerStories?.stories?.length || 0, stories: getProfileStoryItems(peerStories)});
      }).catch(() => {}));
    }
    if(user && peer?.pFlags?.bot && managers.appBotsManager?.getBotRecommendations) {
      promises.push(Promise.resolve().then(() => managers.appBotsManager.getBotRecommendations(peerId)).then((recommendations) => {
        if(version !== requestVersion || disposed) return;
        publish({
          recommendedBots: recommendations?.users || [],
          recommendedBotsCount: recommendations?.count || 0
        });
      }).catch(() => {}));
    }
    if(!options.deferSharedMediaCounters && managers.appMessagesManager?.getSearchCounters) {
      promises.push(
        Promise.resolve()
          .then(() => managers.appMessagesManager.getSearchCounters(peerId, SHARED_MEDIA_COUNTER_FILTERS, true, threadId))
          .then((counters) => {
            if(version !== requestVersion || disposed || !Array.isArray(counters)) return;
            setSharedMediaCounters(extractSharedMediaCounterMap(counters));
          })
          .catch(() => {})
      );
    }
    await Promise.allSettled(promises);
  }

  async function refresh() {
    if(disposed) return;
    const version = ++requestVersion;
    inFlightRefreshVersion = version;
    const showLoading = !hasLoaded;
    loadError = undefined;
    unavailable = false;
    peer = peerSource?.() || getPeer(peerId) || apiManagerProxy.getPeer(peerId) || peer;
    fullPeer = fullPeerSource?.() || getCachedFullPeer(peerId) || fullPeer;
    if(showLoading) {
      updateSnapshot(true);
    }

    const initiallyDeleted = isDeletedOrEmptyPeer(peer);
    try {
      const profilePromise = initiallyDeleted ?
        Promise.resolve(undefined) :
        (fullPeer ? Promise.resolve(fullPeer) : Promise.resolve().then(() => managers.appProfileManager?.getProfileByPeerId?.(peerId)));
      const mutedPromise = initiallyDeleted ?
        Promise.resolve(false) :
        Promise.resolve().then(() => managers.appNotificationsManager?.isPeerLocalMuted?.({peerId, threadId, respectType: false}));
      const contactPromise = !initiallyDeleted && isUser(peer, peerId) ?
        Promise.resolve().then(() => managers.appPeersManager?.isContact?.(peerId)) :
        Promise.resolve(undefined);

      const [profileResult, mutedResult, contactResult] = await Promise.allSettled([
        profilePromise,
        mutedPromise,
        contactPromise
      ]);
      if(disposed || version !== requestVersion) return;

      peer = peerSource?.() || getPeer(peerId) || apiManagerProxy.getPeer(peerId) || peer;
      if(profileResult.status === 'fulfilled' && profileResult.value) {
        fullPeer = profileResult.value;
      } else if(profileResult.status === 'rejected') {
        if(isDeletedOrUnavailableError(profileResult.reason)) {
          unavailable = true;
          loadError = undefined;
        } else {
          loadError = profileResult.reason;
        }
      }
      if(!peer && !fullPeer && !loadError) {
        unavailable = true;
      }
      if(mutedResult.status === 'fulfilled' && mutedResult.value !== undefined) {
        muted = !!mutedResult.value;
      }
      if(contactResult.status === 'fulfilled' && contactResult.value !== undefined) {
        isContact = !!contactResult.value;
      }
    } catch(error) {
      if(disposed || version !== requestVersion) return;
      if(isDeletedOrUnavailableError(error)) {
        unavailable = true;
        loadError = undefined;
      } else {
        loadError = error;
      }
    } finally {
      if(!disposed && version === requestVersion) {
        if(!loadError) {
          hasLoaded = true;
        }
        updateSnapshot(false);
      }
    }
    if(disposed || version !== requestVersion) return;
    try {
      await loadExtras(version);
    } finally {
      if(inFlightRefreshVersion === version) {
        inFlightRefreshVersion = 0;
      }
    }
  }

  function listen(name, callback) {
    eventSource.addEventListener(name, callback);
    rootListeners.push([name, callback]);
  }

  [
    'avatar_update',
    'chat_update',
    'contacts_update',
    'dialog_notify_settings',
    'peer_full_update',
    'peer_stories',
    'privacy_update',
    'stories_read',
    'user_update'
  ].forEach((name) => listen(name, (payload) => {
    if(matchesProfilePeerEvent(name, payload, {currentPeer: peer, myId, peerId})) {
      void refresh();
    }
  }));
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
    if(inFlightRefreshVersion !== requestVersion) {
      void loadExtras(requestVersion);
    }
  });
  const unsubscribeSettings = appSettingsSource.subscribe((update) => {
    if(isRelevantProfileSettingsUpdate(update)) {
      updateSnapshot(snapshot.loading);
    }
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
    setSharedMediaCounters,
    runAction(action, value) {
      if(disposed) return;
      const callback = actions[action];
      if(typeof callback !== 'function') return;
      try {
        const result = callback(value, snapshot);
        if(action === 'toggleMute') {
          muted = !!value;
          updateSnapshot(snapshot.loading);
        }
        if(result && typeof result.catch === 'function') {
          return result.catch((error) => {
            if(!disposed && !isDeletedOrUnavailableError(error)) {
              console.error('peer profile action error', action, error);
            }
          });
        }
        return result;
      } catch(error) {
        if(!disposed && !isDeletedOrUnavailableError(error)) {
          console.error('peer profile action error', action, error);
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}
