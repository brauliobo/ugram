import {copyTextToClipboard} from '@helpers/clipboard';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import {copyPeerId, copyPhoneNumber, copyTmeLink, copyUsername} from '@helpers/copyContact';
import {
  isDeletedOrEmptyPeer,
  isDeletedOrUnavailableError
} from '@helpers/isDeletedOrUnavailableError';
import formatUserPhone from '@components/wrappers/formatUserPhone';
import {appSettings, appSettingsSource} from '@stores/appSettings';
import {getCachedFullPeer, getFullPeerAccessor} from '@stores/fullPeers';
import {getPeer, getPeerAccessor} from '@stores/peers';
import {communitiesStore} from '@stores/communities';
import showMyQrCodePopup from '@components/popups/myQrCode';
import {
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
  getSharedMediaCounterFilters,
  isAnonymousPhoneNumber,
  isProfileSelf
} from './profilePresentation';
import backend, {BACKEND_EVENTS} from '@backend';

function isUser(peer, peerId) {
  return backend.model.peer.isUser(peer) || peerId?.isUser?.();
}

function getPeerIdIsUser(targetPeerId, currentPeer) {
  if(typeof targetPeerId?.isUser === 'function') return targetPeerId.isUser();
  if(typeof targetPeerId === 'number') return targetPeerId > 0;
  if(currentPeer) return backend.model.peer.isUser(currentPeer);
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

function matchesProfilePeerId(targetPeerId, candidatePeerId, currentPeer) {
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

function isRelevantProfileSettingsUpdate(update) {
  const keys = update?.keys;
  if(!Array.isArray(keys) || !keys.length) return true;
  return RELEVANT_PROFILE_SETTINGS_KEYS.has(keys[0]);
}

export function matchesProfilePeerEvent(eventName, payload, {currentPeer, myId, peerId}) {
  if(eventName === BACKEND_EVENTS.CHAT_UPDATE) {
    if(getPeerIdIsUser(peerId, currentPeer) !== false) return false;
    const chatId = payload?.chatId ?? payload;
    const targetChatId = getTargetChatId(peerId);
    return chatId !== undefined && targetChatId !== undefined && String(chatId) === String(targetChatId);
  }
  if(eventName === BACKEND_EVENTS.USER_UPDATE || eventName === BACKEND_EVENTS.CONTACTS_UPDATE) {
    if(getPeerIdIsUser(peerId, currentPeer) === false) return false;
    const userId = payload?.userId ?? payload;
    const targetUserId = getTargetUserId(peerId);
    return userId !== undefined && targetUserId !== undefined && String(userId) === String(targetUserId);
  }
  if(eventName === BACKEND_EVENTS.DIALOG_NOTIFY_SETTINGS) {
    return matchesProfilePeerId(peerId, payload?.peerId, currentPeer);
  }
  if(
    eventName === BACKEND_EVENTS.AVATAR_UPDATE ||
    eventName === BACKEND_EVENTS.PEER_FULL_UPDATE ||
    eventName === BACKEND_EVENTS.PEER_STORIES ||
    eventName === BACKEND_EVENTS.STORIES_READ
  ) {
    return matchesProfilePeerId(peerId, payload?.peerId ?? payload, currentPeer);
  }
  if(eventName === BACKEND_EVENTS.PRIVACY_UPDATE) {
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

function buildPeerProfileMoreItems(capabilities) {
  const items = [];
  if(capabilities.addContact) items.push({action: 'addContact', icon: 'adduser', label: 'AddContact'});
  if(capabilities.openChannel) items.push({action: 'message', icon: 'message', label: 'Open'});
  if(capabilities.editContact) items.push({action: 'edit', icon: 'edit', label: 'Edit'});
  if(capabilities.secretChat) items.push({action: 'secretChat', icon: 'lock', label: 'SecretChat'});
  if(capabilities.shareContact) items.push({action: 'share', icon: 'forward', label: 'ShareContact'});
  if(capabilities.report) items.push({action: 'report', icon: 'flag', label: 'ReportChat'});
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
    starsRating: undefined,
    status: '',
    stories: [],
    unavailable: false,
    usernames: [],
    username: ''
  };
}

function createPeerProfileActions({actions = {}, peerId, threadId} = {}) {
  const openCollectibleInfo = (profile, fallback, details) =>
    import('@components/popups/collectibleInfo').then(({default: showCollectibleInfoPopup}) =>
      showCollectibleInfoPopup({peerId: profile.peerId || peerId, ...details, onFail: fallback})
    );

  const defaults = {
    secretChat: (_, profile) => import('@components/popups/secretChat').then(({openSecretChat}) => openSecretChat(getTargetUserId(peerId), getProfilePeerName(profile.peer))),
    addContact: (_value, profile) => {
      const peer = profile?.peer;
      const userId = profile?.peerId?.toUserId?.() || profile?.peerId || peerId?.toUserId?.() || peerId;
      return backend.contacts.add({
        peerId: userId,
        firstName: backend.model.peer.firstName(peer),
        lastName: backend.model.peer.lastName(peer),
        phone: peer?.phone || '',
        sharePhone: false
      });
    },
    copy: (value) => copyTextToClipboard(value),
    copyPeerId: (id) => copyPeerId(id),
    leaveChat: () => {
      if(!peerId?.isAnyChat?.()) return;
      return backend.chats.leave(peerId);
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
      const url = backend.model.peer.botProfile(botInfo)?.privacyPolicyUrl;
      if(url) {
        safeWindowOpen(url);
      }
    },
    openDiscussion: (_value, profile) => {
      const targetPeerId = backend.model.peer.linkedDiscussionPeerId(profile?.fullPeer);
      if(!targetPeerId) return;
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
      if(backend.model.peer.isCollectibleUsername(profile?.peer, username)) {
        return openCollectibleInfo(profile, fallback, {username});
      }
      fallback();
    },
    openLink: (_value, profile) => {
      if(!profile?.link) return;
      const fallback = () => copyTmeLink(profile.link.replace(/^t\.me\//, ''));
      if(!profile.isTopic && profile.linkUsername && backend.model.peer.isCollectibleUsername(profile.peer, profile.linkUsername)) {
        return openCollectibleInfo(profile, fallback, {username: profile.linkUsername});
      }
      fallback();
    },
    qr: () => showMyQrCodePopup(peerId),
    toggleMute: (mute) => backend.dialogs.setMute({peerId, threadId, muted: mute}),
    block: () => backend.users.setBlocked({peerId, blocked: true}),
    unblock: () => backend.users.setBlocked({peerId, blocked: false})
  };
  return {...defaults, ...actions};
}

export function createPeerProfileController(options) {
  const peerId = options.peerId;
  const threadId = options.threadId;
  const myId = backend.session.peekMyId();
  const peerSource = getPeerAccessor(peerId);
  const fullPeerSource = getFullPeerAccessor(peerId);
  const actions = createPeerProfileActions({
    actions: options.actions,
    peerId,
    threadId
  });
  const listeners = new Set();
  const rootListeners = [];
  let disposed = false;
  let hasLoaded = false;
  let hasLoadedExtras = false;
  let inFlightRefreshVersion = 0;
  let requestVersion = 0;
  let extrasRequestVersion = 0;
  let peer = peerSource() || getPeer(peerId) || backend.peers.peek(peerId);
  let fullPeer = fullPeerSource() || getCachedFullPeer(peerId);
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
    const usernames = backend.model.peer.activeUsernames(peer);
    if(usernames.length) return `t.me/${usernames[0]}`;
    const inviteLink = backend.model.peer.primaryInviteLink(fullPeer);
    if(inviteLink) return inviteLink.replace(/^https?:\/\//, '');
  }

  function getLinkedCommunity() {
    const linkedCommunityId = backend.model.peer.linkedCommunityId(peer);
    if(!linkedCommunityId) return;
    const communityPeerId = linkedCommunityId.toPeerId(true);
    const community = getPeer(communityPeerId) || backend.peers.peek(communityPeerId);
    const full = communitiesStore.getCommunityFulls()[String(linkedCommunityId)];
    return {
      count: backend.model.peer.reportedParticipantsCount(full),
      hidden: backend.model.peer.isHidden(community),
      peerId: communityPeerId,
      title: community?.title || '',
      joined: !backend.model.peer.isLeft(community)
    };
  }

  function makeSnapshot(loading = snapshot.loading) {
    const user = isUser(peer, peerId);
    const peerDeleted = isDeletedOrEmptyPeer(peer);
    const isDeleted = peerDeleted || unavailable;
    const isUnavailable = isDeleted;
    const usernames = isUnavailable ? [] : backend.model.peer.activeUsernames(peer);
    const self = isProfileSelf(peerId, myId);
    const birthday = !isUnavailable && user ? getProfileBirthdayDetails(fullPeer?.birthday) : undefined;
    const businessProfile = !isUnavailable ? backend.model.peer.businessProfile(fullPeer) : undefined;
    const businessWorkHours = user ? getProfileBusinessWorkHours(businessProfile?.workHours) : undefined;
    const savedMusic = !isUnavailable ? backend.model.peer.savedMusic(fullPeer) : undefined;
    const music = savedMusic ? getProfileMusicDetails(savedMusic) : undefined;
    const isBot = !isUnavailable && backend.model.peer.isBot(peer);
    const blocked = !isUnavailable && backend.model.peer.isBlocked(fullPeer);
    const canCall = !isUnavailable && user && !isBot && backend.model.peer.hasPhoneCallsAvailable(fullPeer) && !backend.model.peer.hasPhoneCallsPrivate(fullPeer);
    const isTopic = !isUnavailable && !!(threadId && (backend.model.peer.isForum(peer) || backend.model.peer.isBotForumView(peer)));
    const rawPhone = !isUnavailable && user && !self && peer?.phone ? String(peer.phone) : '';
    const isAnonymousPhone = isAnonymousPhoneNumber(rawPhone);
    const linkUsername = !isUnavailable && !user && usernames.length ? usernames[0] : undefined;
    const link = isUnavailable ? undefined : getLink();
    const chatManagement = isUnavailable ? undefined : buildChatManagementSummary(peer, fullPeer);
    const resolvedName = getProfilePeerName(peer);
    const isSupport = backend.model.peer.isSupport(peer);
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
      block: user && !self && !isSupport && !blocked,
      call: canCall && typeof actions.call === 'function',
      discuss: !user && !!backend.model.peer.linkedDiscussionPeerId(fullPeer) && typeof actions.openDiscussion === 'function',
      editContact: user && !self && isContact && typeof actions.edit === 'function',
      manage: !user && !!chatManagement?.canManage && typeof actions.manage === 'function',
      message: !self && typeof actions.message === 'function',
      openChannel: !user && !!chatManagement?.isBroadcast && typeof actions.message === 'function',
      qr: typeof actions.qr === 'function',
      report: !self && !isSupport && backend.supports('messages.report') && typeof actions.report === 'function',
      secretChat: user && !self && !isBot && !isSupport && backend.supports('secretChats'),
      shareContact: user && !self && isContact && !!peer?.phone && typeof actions.share === 'function',
      unblock: user && !self && !isSupport && blocked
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
      botInfo: isUnavailable ? undefined : backend.model.peer.botInfos(fullPeer)[0],
      businessWorkHours,
      capabilities,
      chatManagement,
      commonGroupsCount: isUnavailable ? 0 : (backend.model.peer.commonChatsCount(fullPeer) || 0),
      contactNote: isUnavailable ? '' : asProfileText(fullPeer?.note),
      error: isUnavailable ? undefined : loadError,
      fullPeer: isUnavailable ? undefined : fullPeer,
      hasSavedMusic: !!savedMusic,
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
      location: isUnavailable ? '' : asProfileText(businessProfile?.location?.address || fullPeer?.location?.address),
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
      personalChannel: (() => {
        const personalChannelInfo = !isUnavailable ? backend.model.peer.personalChannel(fullPeer) : undefined;
        return personalChannelInfo ? {
          peerId: personalChannelInfo.peerId,
          title: getProfilePeerName(getPeer(personalChannelInfo.peerId))
        } : undefined;
      })(),
      pinnedGifts: isUnavailable ? [] : snapshot.pinnedGifts,
      postsCount: isUnavailable ? 0 : (fullPeer?.stories?.count || fullPeer?.stories?.stories?.length || snapshot.stories.length),
      recommendedBots: isUnavailable ? [] : snapshot.recommendedBots,
      recommendedBotsCount: isUnavailable ? 0 : snapshot.recommendedBotsCount,
      sharedMediaCounters: isUnavailable ? {} : {...sharedMediaCounters},
      sharedMediaRows: isUnavailable ? [] : buildSharedMediaCounterRows(sharedMediaCounters),
      starsRating: isUnavailable ? undefined : backend.model.peer.starsRating(fullPeer),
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

  async function loadExtras(version = ++extrasRequestVersion) {
    if(disposed || unavailable || isDeletedOrEmptyPeer(peer)) return;
    hasLoadedExtras = true;
    const user = isUser(peer, peerId);
    const promises = [];
    if(user && backend.model.peer.giftsCount(fullPeer)) {
      promises.push(Promise.resolve().then(() => backend.payments.getPinnedGifts(peerId)).then((gifts) => {
        if(version !== extrasRequestVersion || disposed) return;
        const pinnedGifts = getProfilePinnedGifts(gifts);
        publish({pinnedGifts});
        options.onPinnedGiftsChange?.(gifts);
      }).catch(() => {}));
    }
    if(user && !isProfileSelf(peerId, myId)) {
      promises.push(Promise.resolve().then(() => backend.stories.getPeerStories(peerId)).then((peerStories) => {
        if(version !== extrasRequestVersion || disposed) return;
        publish({postsCount: peerStories?.stories?.length || 0, stories: getProfileStoryItems(peerStories)});
      }).catch(() => {}));
    }
    if(user && backend.model.peer.isBot(peer)) {
      promises.push(Promise.resolve().then(() => backend.bots.getBotRecommendations(peerId)).then((recommendations) => {
        if(version !== extrasRequestVersion || disposed) return;
        publish({
          recommendedBots: recommendations?.users || [],
          recommendedBotsCount: recommendations?.count || 0
        });
      }).catch(() => {}));
    }
    if(!options.deferSharedMediaCounters) {
      promises.push(
        Promise.resolve()
          .then(() => backend.messages.getSearchCounters({peerId, filters: getSharedMediaCounterFilters(), canCache: true, threadId}))
          .then((counters) => {
            if(version !== extrasRequestVersion || disposed || !Array.isArray(counters)) return;
            setSharedMediaCounters(extractSharedMediaCounterMap(counters));
          })
          .catch(() => {})
      );
    }
    await Promise.allSettled(promises);
  }

  async function refresh({includeExtras = true} = {}) {
    if(disposed) return;
    const version = ++requestVersion;
    inFlightRefreshVersion = version;
    const showLoading = !hasLoaded;
    loadError = undefined;
    unavailable = false;
    peer = peerSource() || getPeer(peerId) || backend.peers.peek(peerId) || peer;
    fullPeer = fullPeerSource() || getCachedFullPeer(peerId) || fullPeer;
    if(showLoading) {
      updateSnapshot(true);
    }

    const initiallyDeleted = isDeletedOrEmptyPeer(peer);
    try {
      const profilePromise = initiallyDeleted ?
        Promise.resolve(undefined) :
        (fullPeer ? Promise.resolve(fullPeer) : Promise.resolve().then(() => backend.profile.getFull({peerId})));
      const mutedPromise = initiallyDeleted ?
        Promise.resolve(false) :
        Promise.resolve().then(() => backend.account.isPeerMuted({peerId, threadId, respectType: false}));
      const contactPromise = !initiallyDeleted && isUser(peer, peerId) ?
        Promise.resolve().then(async() => backend.model.peer.isContact(await backend.peers.get(peerId))) :
        Promise.resolve(undefined);

      const [profileResult, mutedResult, contactResult] = await Promise.allSettled([
        profilePromise,
        mutedPromise,
        contactPromise
      ]);
      if(disposed || version !== requestVersion) return;

      peer = peerSource() || getPeer(peerId) || backend.peers.peek(peerId) || peer;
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
      if(includeExtras || !hasLoadedExtras) {
        await loadExtras(++extrasRequestVersion);
      }
    } finally {
      if(inFlightRefreshVersion === version) {
        inFlightRefreshVersion = 0;
      }
    }
  }

  function listen(name, callback) {
    rootListeners.push(backend.events.on(name, callback));
  }

  const EXTRAS_REFRESH_EVENTS = new Set([
    BACKEND_EVENTS.AVATAR_UPDATE,
    BACKEND_EVENTS.PEER_FULL_UPDATE,
    BACKEND_EVENTS.PEER_STORIES,
    BACKEND_EVENTS.STORIES_READ
  ]);
  [
    BACKEND_EVENTS.AVATAR_UPDATE,
    BACKEND_EVENTS.CHAT_UPDATE,
    BACKEND_EVENTS.CONTACTS_UPDATE,
    BACKEND_EVENTS.DIALOG_NOTIFY_SETTINGS,
    BACKEND_EVENTS.PEER_FULL_UPDATE,
    BACKEND_EVENTS.PEER_STORIES,
    BACKEND_EVENTS.PRIVACY_UPDATE,
    BACKEND_EVENTS.STORIES_READ,
    BACKEND_EVENTS.USER_UPDATE
  ].forEach((name) => listen(name, (payload) => {
    if(matchesProfilePeerEvent(name, payload, {currentPeer: peer, myId, peerId})) {
      void refresh({includeExtras: EXTRAS_REFRESH_EVENTS.has(name)});
    }
  }));
  listen(BACKEND_EVENTS.BOT_RECOMMENDATIONS_UPDATE, (update) => {
    const botUserId = peerId?.toUserId?.() || peerId;
    if(String(update?.botId) !== String(botUserId)) return;
    publish({
      recommendedBots: update.users || [],
      recommendedBotsCount: update.count || 0
    });
  });
  let unsubscribeFullPeer;
  const syncFullPeerSubscription = () => {
    if(isDeletedOrEmptyPeer(peer)) {
      unsubscribeFullPeer?.();
      unsubscribeFullPeer = undefined;
      return;
    }
    if(unsubscribeFullPeer) return;
    unsubscribeFullPeer = fullPeerSource.subscribe((nextFullPeer) => {
      if(nextFullPeer) fullPeer = nextFullPeer;
      updateSnapshot(false);
      if(inFlightRefreshVersion !== requestVersion) {
        void loadExtras(++extrasRequestVersion);
      }
    });
  };
  const unsubscribePeer = peerSource.subscribe((nextPeer) => {
    if(nextPeer) peer = nextPeer;
    syncFullPeerSubscription();
    updateSnapshot(false);
  });
  syncFullPeerSubscription();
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
    extrasRequestVersion++;
    unsubscribePeer();
    unsubscribeFullPeer?.();
    unsubscribeFullPeer = undefined;
    unsubscribeSettings?.();
    rootListeners.forEach((unsubscribe) => unsubscribe());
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
