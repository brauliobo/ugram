import {AppEditContactTab} from '@components/vueTabs/chatTopbarNavigation';
import confirmationPopup from '@components/confirmationPopup';
import appSidebarRight from '@components/sidebarRight';
import {toastNew} from '@components/toast';
import showShareContactPicker from '@components/profile/shareContact';
import formatUserPhone from '@components/wrappers/formatUserPhone';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import getUserStatusString from '@components/wrappers/getUserStatusString';
import ListenerSetter from '@helpers/listenerSetter';
import {copyTextToClipboard} from '@helpers/clipboard';
import {
  isDeletedOrEmptyPeer,
  isDeletedOrUnavailableError
} from '@helpers/isDeletedOrUnavailableError';
import apiManagerProxy from '@lib/apiManagerProxy';
import appImManager from '@lib/appImManager';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import {openAvatarPhotoViewer, openPinnedGiftViewer} from '@components/mediaViewer/profileDetailViewerMount';
import {getProfilePeerName} from './profilePresentation';
import showPeerBirthdayPopup from './profileBirthdayPopup';
import showPeerReport from './profileReportPopup';
import {
  createUserProfileDialogController,
  createUserProfileDialogViewController
} from './userProfileDialogController';
import {getUserProfileDialogSnapshot, ProfileDialogSection} from './userProfileDialogModel';

const MEDIA_COUNTER_FILTERS = [{_: 'inputMessagesFilterPhotoVideo'}, {
  _: 'inputMessagesFilterDocument'
}, {
  _: 'inputMessagesFilterUrl'
}, {
  _: 'inputMessagesFilterRoundVoice'
}];

export function translateUserProfileDialog(key, args) {
  return i18n(key, args).textContent;
}

function openEditContact(peerId) {
  const tab = appSidebarRight.createTab(AppEditContactTab);
  tab.open(peerId);
  appSidebarRight.toggleSidebar(true);
}

function getProfileName(user) {
  return getProfilePeerName(user) || getPeerActiveUsernames(user || {})[0] || i18n('HiddenName').textContent;
}

async function openProfileSection(peerId, section) {
  const tab = appSidebarRight.createSharedMediaTab();
  tab.isFirst = true;
  tab.setPeer(peerId);
  (await tab.fillProfileElements())();
  await tab.loadSidebarMedia(true);
  tab.setSearchTab(section);
  await tab.open();
  appSidebarRight.toggleSidebar(true);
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
          descriptionLangArgs: [getProfileName(apiManagerProxy.getUser(peerId.toUserId()))],
          button: {langKey: 'BlockUser', isDanger: true}
        });
        await rootScope.managers.appUsersManager.toggleBlock(peerId, true);
        toastNew({langPackKey: 'UserBlocked'});
      },
      call: () => appImManager.callUser(peerId.toUserId(), 'voice'),
      copy: (_peerId, value) => copyTextToClipboard(value),
      edit: () => openEditContact(peerId),
      birthday: (_peerId, birthday) => showPeerBirthdayPopup(birthday),
      message: () => appImManager.setInnerPeer({peerId}),
      location: (_peerId, value) => copyTextToClipboard(value),
      openSection: (_peerId, section) => openProfileSection(peerId, section),
      openBotApp: () => appImManager.setInnerPeer({peerId}),
      openBotPrivacy: (_peerId, botInfo) => window.open(botInfo.privacy_policy_url, '_blank', 'noopener'),
      openCommunity: (_peerId, community) => appImManager.setInnerPeer({peerId: community.peerId}),
      openAvatar: () => openAvatarPhotoViewer({peerId}),
      openGift: (_peerId, gift) => openPinnedGiftViewer({gift, peerId}),
      openPersonalChannel: (_peerId, channel) => appImManager.setInnerPeer({peerId: channel.peerId}),
      openPosts: () => openProfileSection(peerId, ProfileDialogSection.posts),
      openSavedMusic: () => openProfileSection(peerId, ProfileDialogSection.sharedMedia),
      openStories: () => openProfileSection(peerId, ProfileDialogSection.posts),
      openStory: () => openProfileSection(peerId, ProfileDialogSection.posts),
      qr: async() => {
        const {default: showMyQrCodePopup} = await import('@components/popups/myQrCode');
        return showMyQrCodePopup(peerId);
      },
      report: () => showPeerReport(peerId),
      share: () => showShareContactPicker({
        contactPeerId: peerId,
        managers: rootScope.managers,
        appImManager
      }),
      toggleMute: (_peerId, mute) => rootScope.managers.appMessagesManager.togglePeerMute({
        peerId,
        mute
      }),
      unblock: async() => {
        await rootScope.managers.appUsersManager.toggleBlock(peerId, false);
        toastNew({langPackKey: 'UserUnblocked'});
      }
    }
  });
}

function resolveCachedUser(peerId) {
  const userId = peerId?.toUserId?.() ?? peerId;
  return apiManagerProxy.getUser?.(userId) || apiManagerProxy.getPeer?.(peerId);
}

export async function loadProductionUserProfileSnapshot(peerId, {
  managers = rootScope.managers,
  myId = rootScope.myId,
  getCachedUser = () => resolveCachedUser(peerId),
  getCachedPeer = (targetPeerId) => apiManagerProxy.getPeer?.(targetPeerId),
  translate = translateUserProfileDialog
} = {}) {
  const initialUser = getCachedUser();
  const initiallyDeleted = isDeletedOrEmptyPeer(initialUser);

  const [peerResult, fullUserResult, countersResult, isContactResult, mutedResult] = await Promise.allSettled([
    initialUser ? Promise.resolve(initialUser) : Promise.resolve(managers.appPeersManager?.getPeer?.(peerId)),
    initiallyDeleted ? Promise.resolve(undefined) : Promise.resolve(managers.appProfileManager?.getProfileByPeerId?.(peerId)),
    initiallyDeleted ? Promise.resolve(undefined) : Promise.resolve(managers.appMessagesManager?.getSearchCounters?.(peerId, MEDIA_COUNTER_FILTERS)),
    initiallyDeleted ? Promise.resolve(false) : Promise.resolve(managers.appPeersManager?.isContact?.(peerId)),
    initiallyDeleted ? Promise.resolve(false) : Promise.resolve(managers.appNotificationsManager?.isPeerLocalMuted?.({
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

  const counters = countersResult.status === 'fulfilled' && Array.isArray(countersResult.value) ?
    countersResult.value :
    undefined;
  const isContact = isContactResult.status === 'fulfilled' ? !!isContactResult.value : false;
  const muted = mutedResult.status === 'fulfilled' ? !!mutedResult.value : false;

  const username = !unavailable && user ? getPeerActiveUsernames(user)[0] : undefined;
  const personalChannelPeerId = !unavailable ? fullUser?.personal_channel_id?.toPeerId?.(true) : undefined;
  const personalChannelPeer = personalChannelPeerId && getCachedPeer(personalChannelPeerId);
  const name = isDeleted ?
    (getProfilePeerName(user) || translate('HiddenName')) :
    (user ? getProfileName(user) : '');
  const status = isDeleted ?
    translate('ALongTimeAgo') :
    (user ? getUserStatusString(user).textContent : '');

  return getUserProfileDialogSnapshot({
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

function subscribeToProductionProfile(refresh) {
  const listenerSetter = new ListenerSetter();
  for(const event of ['contacts_update', 'peer_full_update', 'user_update']) {
    listenerSetter.add(rootScope)(event, refresh);
  }
  return () => listenerSetter.removeAll();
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
    subscribe: subscribeToProductionProfile
  });
}
