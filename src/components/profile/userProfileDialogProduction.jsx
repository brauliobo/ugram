import {createMemo, createResource} from 'solid-js';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import confirmationPopup from '@components/confirmationPopup';
import PeerTitle from '@components/peerTitle';
import Row from '@components/rowTsx';
import {AppEditContactTab} from '@components/solidJsTabs/tabs';
import {toastNew} from '@components/toast';
import ListenerSetter from '@helpers/listenerSetter';
import {subscribeOn} from '@helpers/solid/subscribeOn';
import appImManager from '@lib/appImManager';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import appSidebarRight from '@components/sidebarRight';
import {showPeerReport} from '@components/popups/reportAd';
import useFullPeer from '@hooks/useFullPeer';
import {usePeer} from '@helpers/solid/peers';
import showShareContactPicker from './shareContact';
import {
  getUserProfileDataCenter,
  getUserProfileDialogCapabilities,
  getUserProfileDialogEntries
} from './userProfileDialogModel';
import {createUserProfileDialogController} from './userProfileDialogController';
import {
  UserProfileDialogActions,
  UserProfileDialogSections
} from './userProfileDialogSurface';

const MEDIA_COUNTER_FILTERS = [{_: 'inputMessagesFilterPhotoVideo'}, {
  _: 'inputMessagesFilterDocument'
}, {
  _: 'inputMessagesFilterUrl'
}, {
  _: 'inputMessagesFilterRoundVoice'
}];

function label(key, args) {
  return i18n(key, args).textContent;
}

const PROFILE_LABELS = {
  addContact: label('AddContact'),
  block: label('BlockUser'),
  call: label('Call'),
  commonGroups: (count) => label('CommonGroups', [count]),
  dataCenter: label('Profile.DataCenter'),
  dataCenterValue: (value) => label('Profile.DataCenterValue', [value]),
  edit: label('Edit'),
  itemsCount: (count) => label('Profile.ItemsCount', [count]),
  message: label('Message'),
  more: label('More'),
  mute: label('ChatList.Context.Mute'),
  posts: label('ProfileStories'),
  report: label('ReportChat'),
  share: label('ShareContact'),
  sharedMedia: label('PeerInfo.SharedMedia'),
  unblock: label('Unblock'),
  unmute: label('ChatList.Context.Unmute')
};

function openEditContact(peerId, close) {
  close();
  const tab = appSidebarRight.createTab(AppEditContactTab);
  tab.open(peerId);
  appSidebarRight.toggleSidebar(true);
}

async function openProfileSection(peerId, section, close) {
  const tab = appSidebarRight.createSharedMediaTab();
  tab.isFirst = true;
  tab.setPeer(peerId);
  (await tab.fillProfileElements())();
  await tab.loadSidebarMedia(true);
  tab.setSearchTab(section);
  await tab.open();
  appSidebarRight.toggleSidebar(true);
}

function createProductionController(peerId, close) {
  return createUserProfileDialogController({
    peerId,
    close,
    actions: {
      addContact: () => openEditContact(peerId, () => undefined),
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
      edit: () => openEditContact(peerId, () => undefined),
      message: () => appImManager.setInnerPeer({peerId}),
      openSection: (_peerId, section) => openProfileSection(peerId, section, () => undefined),
      report: () => showPeerReport(peerId),
      share: () => showShareContactPicker({contactPeerId: peerId, managers: rootScope.managers, appImManager}),
      toggleMute: (_peerId, mute) => rootScope.managers.appMessagesManager.togglePeerMute({peerId, mute}),
      unblock: async() => {
        await rootScope.managers.appUsersManager.toggleBlock(peerId, false);
        toastNew({langPackKey: 'UserUnblocked'});
      }
    }
  });
}

function renderProductionMenu({anchor, items}) {
  const listenerSetter = new ListenerSetter();
  ButtonMenuToggle({
    container: anchor,
    direction: 'bottom-left',
    buttons: items.map((item) => ({
      icon: item.icon,
      text: item.label,
      onClick: item.onSelect
    })),
    listenerSetter
  });
  return () => listenerSetter.removeAll();
}

function ProductionInfoRow(props) {
  return (<Row
    class={props.class}
    clickable={props.onActivate}
    tabIndex={props.onActivate ? 0 : undefined}
    aria-label={props.onActivate ? props.label : undefined}
  >
    <Row.Icon icon={props.icon}/>
    <Row.Title>{props.label}</Row.Title>
    <Row.Subtitle>{props.subtitle}</Row.Subtitle>
    {props.trailingIcon && <Row.RightContent><span class={`tgico tgico-${props.trailingIcon}`}/></Row.RightContent>}
  </Row>);
}

export function UserProfileDialogProductionActions(props) {
  const peer = usePeer(props.peerId);
  const fullPeer = useFullPeer(props.peerId);
  const [isContact, {refetch: refetchContact}] = createResource(
    () => props.peerId,
    () => rootScope.managers.appPeersManager.isContact(props.peerId)
  );
  const [muted, {refetch: refetchMuted}] = createResource(() => {
    return rootScope.managers.appNotificationsManager.isPeerLocalMuted({
      peerId: props.peerId,
      respectType: false
    });
  });
  const capabilities = createMemo(() => getUserProfileDialogCapabilities({
    peerId: props.peerId,
    myId: rootScope.myId,
    user: peer,
    fullUser: fullPeer(),
    isContact: isContact()
  }));
  const controller = props.controller || createProductionController(props.peerId, props.close);
  subscribeOn(rootScope)('contacts_update', refetchContact);

  return (<UserProfileDialogActions
    capabilities={capabilities()}
    controller={controller}
    labels={PROFILE_LABELS}
    muted={muted()}
    refreshMuted={refetchMuted}
    renderMenu={renderProductionMenu}
  />);
}

export function UserProfileDialogProductionSections(props) {
  const peer = usePeer(props.peerId);
  const fullPeer = useFullPeer(props.peerId);
  const [mediaCount] = createResource(() => props.peerId, async(peerId) => {
    const counters = await rootScope.managers.appMessagesManager.getSearchCounters(
      peerId,
      MEDIA_COUNTER_FILTERS
    );
    return counters.reduce((total, counter) => total + counter.count, 0);
  });
  const [isContact] = createResource(
    () => props.peerId,
    () => rootScope.managers.appPeersManager.isContact(props.peerId)
  );
  const capabilities = createMemo(() => getUserProfileDialogCapabilities({
    peerId: props.peerId,
    myId: rootScope.myId,
    user: peer,
    fullUser: fullPeer(),
    isContact: isContact()
  }));
  const entries = createMemo(() => getUserProfileDialogEntries({
    fullUser: fullPeer(),
    mediaCount: mediaCount()
  }));
  const controller = props.controller || createProductionController(props.peerId, props.close);

  return (<UserProfileDialogSections
    capabilities={capabilities()}
    controller={controller}
    dataCenter={getUserProfileDataCenter(peer, fullPeer())}
    entries={entries()}
    labels={PROFILE_LABELS}
    loading={!fullPeer()}
    renderInfoRow={(rowProps) => <ProductionInfoRow {...rowProps}/>}
  />);
}
