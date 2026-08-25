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

async function loadProductionSnapshot(peerId) {
  const managers = rootScope.managers;
  const [fullUser, counters, isContact, muted] = await Promise.all([
    managers.appProfileManager.getProfileByPeerId(peerId),
    managers.appMessagesManager.getSearchCounters(peerId, MEDIA_COUNTER_FILTERS),
    managers.appPeersManager.isContact(peerId),
    managers.appNotificationsManager.isPeerLocalMuted({
      peerId,
      respectType: false
    })
  ]);
  const user = apiManagerProxy.getUser(peerId.toUserId());
  const username = getPeerActiveUsernames(user)[0];
  const personalChannelPeerId = fullUser?.personal_channel_id?.toPeerId?.(true);
  const personalChannelPeer = personalChannelPeerId && apiManagerProxy.getPeer(personalChannelPeerId);

  return getUserProfileDialogSnapshot({
    fullUser,
    isContact,
    mediaCount: counters.reduce((total, counter) => total + counter.count, 0),
    muted,
    myId: rootScope.myId,
    name: getProfileName(user),
    peerId,
    phone: user?.phone ? formatUserPhone(user.phone) : undefined,
    status: getUserStatusString(user).textContent,
    user,
    username,
    personalChannel: personalChannelPeerId ? {
      peerId: personalChannelPeerId,
      title: getProfileName(personalChannelPeer)
    } : undefined
  });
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
