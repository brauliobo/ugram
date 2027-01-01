import {openEditContactModal} from '@components/profile/editContactModalMount';
import {openSharedMediaInSidebar} from '@components/profile/peerProfileModalMount';
import confirmationPopup from '@components/confirmationPopup';
import appSidebarRight from '@components/sidebarRight';
import {toastNew} from '@components/toast';
import showShareContactPicker from '@components/profile/shareContact';
import formatUserPhone from '@components/wrappers/formatUserPhone';
import getUserStatusString from '@components/wrappers/getUserStatusString';
import ListenerSetter from '@helpers/listenerSetter';
import {copyTextToClipboard} from '@helpers/clipboard';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import {
  isDeletedOrEmptyPeer,
  isDeletedOrUnavailableError
} from '@helpers/isDeletedOrUnavailableError';
import appImManager from '@lib/appImManager';
import {i18n} from '@lib/langPack';
import {appSettings, appSettingsSource} from '@stores/appSettings';
import {openAvatarPhotoViewer, openPinnedGiftViewer} from '@components/mediaViewer/profileDetailViewerMount';
import {isRelevantProfileSettingsUpdate, matchesProfilePeerEvent} from './peerProfileController';
import {getProfilePeerName} from './profilePresentation';
import showPeerBirthdayPopup from './profileBirthdayPopup';
import showPeerReport from './profileReportPopup';
import {
  createUserProfileDialogController,
  createUserProfileDialogViewController
} from './userProfileDialogController';
import {getUserProfileDialogSnapshot, ProfileDialogSection} from './userProfileDialogModel';
import backend, {BACKEND_EVENTS} from '@backend';
import {SearchFilterKind} from '@backend/model';

function getMediaCounterFilters() {
  return [
    backend.model.input.searchFilter(SearchFilterKind.PHOTO_VIDEO),
    backend.model.input.searchFilter(SearchFilterKind.DOCUMENT),
    backend.model.input.searchFilter(SearchFilterKind.URL),
    backend.model.input.searchFilter(SearchFilterKind.ROUND_VOICE)
  ];
}

export function translateUserProfileDialog(key, args) {
  return i18n(key, args).textContent;
}

function openEditContact(peerId) {
  openEditContactModal({peerId});
}

function getProfileName(user) {
  return getProfilePeerName(user) || backend.model.peer.activeUsernames(user)[0] || i18n('HiddenName').textContent;
}

async function openProfileSection(peerId, section) {
  return openSharedMediaInSidebar({
    sidebar: appSidebarRight,
    peerId,
    mediaTab: section
  });
}

function resolveCachedUser(peerId) {
  const userId = peerId?.toUserId?.() ?? peerId;
  return backend.users.peekUser(userId) || backend.peers.peekPeer(peerId);
}

async function openSavedMusicPlayback(peerId, savedMusic) {
  const doc = savedMusic ||
    backend.model.peer.savedMusic(await backend.profile.getProfileByPeerId(peerId).catch(() => undefined));
  if(backend.model.media.isDocument(doc) && doc?.id) {
    try {
      const [{default: appMediaPlaybackController}, peer] = await Promise.all([
        import('@components/appMediaPlaybackController'),
        backend.peers.resolveOutputPeer(peerId)
      ]);
      const mid = -(Math.abs(Number(doc.id)) || 1);
      const message = backend.model.message.buildLocal({
        id: mid,
        mid,
        peer,
        peerId,
        fromId: peerId,
        date: doc.date || Math.floor(Date.now() / 1000),
        text: '',
        fakeForSavedMusic: true,
        mediaDocument: doc
      });
      const media = appMediaPlaybackController.addMedia({message, autoload: true, clean: false});
      appMediaPlaybackController.willBePlayed(media);
      if(media.readyState >= 2) {
        appMediaPlaybackController.toggle(true, media);
      } else {
        media.addEventListener('canplay', () => {
          if(appMediaPlaybackController.willBePlayedMedia === media) {
            appMediaPlaybackController.toggle(true, media);
          }
        }, {once: true});
      }
      return;
    } catch{
      // Fall back to shared media music tab when inline playback fails.
    }
  }
  return openProfileSection(peerId, 'music');
}

async function openBotMainApp(peerId, botInfo) {
  const user = resolveCachedUser(peerId);
  const botId = peerId?.toUserId?.() ?? peerId;
  const menuButton = backend.model.peer.botProfile(botInfo)?.menuButton;
  const hasMenuWebApp = backend.model.keyboard.isBotMenuButton(menuButton) && !!menuButton.url;
  const hasMainApp = backend.model.peer.isBotHasMainApp(user) || !!botInfo?.main_app;
  if(typeof appImManager?.openWebApp === 'function' && (hasMenuWebApp || hasMainApp)) {
    try {
      await appImManager.openWebApp(hasMenuWebApp ? {
        botId,
        fromBotMenu: true,
        peerId,
        url: menuButton.url
      } : {
        botId,
        main: true,
        peerId
      });
      return;
    } catch{
      // Fall back to opening the bot conversation when launching the Web App fails.
    }
  }
  return appImManager.setInnerPeer({peerId});
}

async function openProfileStory(peerId, story) {
  try {
    const {createStoriesViewerWithPeer} = await import('@components/stories/viewer');
    if(typeof createStoriesViewerWithPeer === 'function') {
      await createStoriesViewerWithPeer({peerId, id: story?.id});
      return;
    }
  } catch{
    // Fall back to the profile stories tab if the story viewer is unavailable.
  }
  return openProfileSection(peerId, ProfileDialogSection.posts);
}

function createProductionActionController(peerId, close) {
  return createUserProfileDialogController({
    peerId,
    close,
    actions: {
      addContact: () => openEditContact(peerId),
      block: async() => {
        await confirmationPopup({
          peerId,
          titleLangKey: 'BlockUser',
          descriptionLangKey: 'AreYouSureBlockContact2',
          descriptionLangArgs: [getProfileName(backend.users.peekUser(peerId.toUserId()))],
          button: {langKey: 'BlockUser', isDanger: true}
        });
        await backend.users.setBlocked({peerId, blocked: true});
        toastNew({langPackKey: 'UserBlocked'});
      },
      call: () => appImManager.callUser(peerId.toUserId(), 'voice'),
      copy: (_peerId, value) => {
        if(!value) return;
        copyTextToClipboard(value);
        toastNew({langPackKey: 'TextCopied'});
      },
      edit: () => openEditContact(peerId),
      birthday: (_peerId, birthday) => showPeerBirthdayPopup(birthday),
      message: () => appImManager.setInnerPeer({peerId}),
      location: (_peerId, value) => {
        if(!value) return;
        copyTextToClipboard(value);
        toastNew({langPackKey: 'TextCopied'});
      },
      openSection: (_peerId, section) => openProfileSection(peerId, section),
      openBotApp: (_peerId, botInfo) => openBotMainApp(peerId, botInfo),
      openBotPrivacy: (_peerId, botInfo) => {
        const url = backend.model.peer.botProfile(botInfo)?.privacyPolicyUrl;
        return url && safeWindowOpen(url);
      },
      openCommunity: (_peerId, community) => appImManager.setInnerPeer({peerId: community.peerId}),
      openAvatar: () => openAvatarPhotoViewer({peerId}),
      openGift: (_peerId, gift) => openPinnedGiftViewer({gift, peerId}),
      openPersonalChannel: (_peerId, channel) => appImManager.setInnerPeer({peerId: channel.peerId}),
      openPosts: () => openProfileSection(peerId, ProfileDialogSection.posts),
      openSavedMusic: (_peerId, savedMusic) => openSavedMusicPlayback(peerId, savedMusic),
      openStories: () => openProfileSection(peerId, ProfileDialogSection.posts),
      openStory: (_peerId, story) => openProfileStory(peerId, story),
      qr: async() => {
        const {default: showMyQrCodePopup} = await import('@components/popups/myQrCode');
        return showMyQrCodePopup(peerId);
      },
      rating: async(_peerId, details) => {
        if(!backend.model.peer.starsRating(details?.userFull)) return;
        const {default: showStarsRatingPopup} = await import('@components/popups/starsRating');
        return showStarsRatingPopup({user: details.user, userFull: details.userFull});
      },
      report: () => showPeerReport(peerId),
      share: () => showShareContactPicker({
        contactPeerId: peerId,
        appImManager
      }),
      toggleMute: (_peerId, mute) => backend.messages.togglePeerMute({
        peerId,
        mute
      }),
      unblock: async() => {
        await backend.users.setBlocked({peerId, blocked: false});
        toastNew({langPackKey: 'UserUnblocked'});
      }
    }
  });
}

export async function loadProductionUserProfileSnapshot(peerId, {
  myId = backend.session.peekMyId(),
  settings = appSettings,
  getCachedUser = () => resolveCachedUser(peerId),
  getCachedPeer = (targetPeerId) => backend.peers.peekPeer(targetPeerId),
  translate = translateUserProfileDialog
} = {}) {
  const initialUser = getCachedUser();
  const initiallyDeleted = isDeletedOrEmptyPeer(initialUser);

  const [peerResult, fullUserResult, countersResult, isContactResult, mutedResult] = await Promise.allSettled([
    initialUser ? Promise.resolve(initialUser) : Promise.resolve(backend.peers.getPeer(peerId)),
    initiallyDeleted ? Promise.resolve(undefined) : Promise.resolve(backend.profile.getProfileByPeerId(peerId)),
    initiallyDeleted ? Promise.resolve(undefined) : Promise.resolve(backend.messages.getSearchCounters({peerId, filters: getMediaCounterFilters()})),
    initiallyDeleted ? Promise.resolve(false) : Promise.resolve(backend.peers.isContact(peerId)),
    initiallyDeleted ? Promise.resolve(false) : Promise.resolve(backend.account.isPeerMuted({
      peerId,
      respectType: false
    }))
  ]);

  const fetchedPeer = peerResult.status === 'fulfilled' ? peerResult.value : undefined;
  const fullUser = fullUserResult.status === 'fulfilled' ? fullUserResult.value : undefined;
  const fullUserError = fullUserResult.status === 'rejected' ? fullUserResult.reason : undefined;
  const peerError = peerResult.status === 'rejected' ? peerResult.reason : undefined;
  const user = getCachedUser() || fetchedPeer || initialUser;

  const unavailableError = [fullUserError, peerError].find((err) => isDeletedOrUnavailableError(err));
  const peerDeleted = isDeletedOrEmptyPeer(user);
  const transientError = !peerDeleted && !unavailableError ? (fullUserError || peerError) : undefined;
  const isDeleted = peerDeleted || !!unavailableError || (!user && !fullUser && !transientError);
  const unavailable = isDeleted;

  let pinnedGifts;
  if(!unavailable && backend.model.peer.giftsCount(fullUser) > 0) {
    try {
      pinnedGifts = await backend.payments.getPinnedGifts(peerId);
    } catch{
      pinnedGifts = undefined;
    }
  }

  const counters = countersResult.status === 'fulfilled' && Array.isArray(countersResult.value) ?
    countersResult.value :
    undefined;
  const isContact = isContactResult.status === 'fulfilled' ? !!isContactResult.value : false;
  const muted = mutedResult.status === 'fulfilled' ? !!mutedResult.value : false;

  const username = !unavailable && user ? backend.model.peer.activeUsernames(user)[0] : undefined;
  const personalChannelPeerId = !unavailable ? backend.model.peer.personalChannel(fullUser)?.peerId : undefined;
  const personalChannelPeer = personalChannelPeerId && getCachedPeer(personalChannelPeerId);
  const name = isDeleted ?
    (getProfilePeerName(user) || translate('HiddenName')) :
    (user ? getProfileName(user) : '');
  const status = isDeleted ?
    translate('ALongTimeAgo') :
    (user ? getUserStatusString(user).textContent : '');

  return getUserProfileDialogSnapshot({
    appSettings: settings,
    error: transientError,
    fullUser,
    isContact,
    isDeleted,
    mediaCount: counters ? counters.reduce((total, counter) => total + (counter?.count || 0), 0) : undefined,
    muted,
    myId,
    name,
    peerId,
    phone: !unavailable && user?.phone ? formatUserPhone(user.phone) : undefined,
    pinnedGifts,
    status,
    unavailable,
    user,
    username,
    personalChannel: personalChannelPeerId ? {
      peerId: personalChannelPeerId,
      title: getProfileName(personalChannelPeer)
    } : undefined
  });
}

async function loadProductionSnapshot(peerId) {
  return loadProductionUserProfileSnapshot(peerId);
}

function subscribeToProductionProfile(peerId, refresh) {
  const listenerSetter = new ListenerSetter();
  for(const event of [BACKEND_EVENTS.CONTACTS_UPDATE, BACKEND_EVENTS.PEER_FULL_UPDATE, BACKEND_EVENTS.USER_UPDATE]) {
    listenerSetter.own(backend.events.on(event, (payload) => {
      if(matchesProfilePeerEvent(event, payload, {peerId})) {
        refresh();
      }
    }));
  }
  const unsubscribeSettings = appSettingsSource.subscribe((update) => {
    if(isRelevantProfileSettingsUpdate(update)) {
      refresh();
    }
  });
  return () => {
    unsubscribeSettings?.();
    listenerSetter.removeAll();
  };
}

export function createProductionUserProfileDialogController({
  actionController,
  close,
  peerId
}) {
  return createUserProfileDialogViewController({
    actionController: actionController || createProductionActionController(peerId, close),
    load: () => loadProductionSnapshot(peerId),
    peerId,
    subscribe: (refresh) => subscribeToProductionProfile(peerId, refresh)
  });
}
