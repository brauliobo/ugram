import {AppEditContactTab} from '@components/solidJsTabs/tabs';
import confirmationPopup from '@components/confirmationPopup';
import PeerTitle from '@components/peerTitle';
import {showPeerReport} from '@components/popups/reportAd';
import appSidebarRight from '@components/sidebarRight';
import {toastNew} from '@components/toast';
import showShareContactPicker from '@components/profile/shareContact';
import formatUserPhone from '@components/wrappers/formatUserPhone';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import getUserStatusString from '@components/wrappers/getUserStatusString';
import ListenerSetter from '@helpers/listenerSetter';
import apiManagerProxy from '@lib/apiManagerProxy';
import appImManager from '@lib/appImManager';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import {
  createUserProfileDialogController,
  createUserProfileDialogViewController
} from './userProfileDialogController';
import {getUserProfileDialogSnapshot} from './userProfileDialogModel';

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
          descriptionLangArgs: [new PeerTitle({peerId}).element],
          button: {langKey: 'BlockUser', isDanger: true}
        });
        await rootScope.managers.appUsersManager.toggleBlock(peerId, true);
        toastNew({langPackKey: 'UserBlocked'});
      },
      call: () => appImManager.callUser(peerId.toUserId(), 'voice'),
      edit: () => openEditContact(peerId),
      message: () => appImManager.setInnerPeer({peerId}),
      openSection: (_peerId, section) => openProfileSection(peerId, section),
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
  const [fullUser, counters, isContact, muted, name] = await Promise.all([
    managers.appProfileManager.getProfileByPeerId(peerId),
    managers.appMessagesManager.getSearchCounters(peerId, MEDIA_COUNTER_FILTERS),
    managers.appPeersManager.isContact(peerId),
    managers.appNotificationsManager.isPeerLocalMuted({
      peerId,
      respectType: false
    }),
    getPeerTitle({peerId, plainText: true})
  ]);
  const user = apiManagerProxy.getUser(peerId.toUserId());
  const username = getPeerActiveUsernames(user)[0];

  return getUserProfileDialogSnapshot({
    fullUser,
    isContact,
    mediaCount: counters.reduce((total, counter) => total + counter.count, 0),
    muted,
    myId: rootScope.myId,
    name,
    peerId,
    phone: user?.phone ? formatUserPhone(user.phone) : undefined,
    status: getUserStatusString(user).textContent,
    user,
    username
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
