import {createMemo, createResource, onCleanup, onMount, Show} from 'solid-js';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import confirmationPopup from '@components/confirmationPopup';
import {IconTsx} from '@components/iconTsx';
import PeerTitle from '@components/peerTitle';
import Row from '@components/rowTsx';
import Section from '@components/section';
import {AppEditContactTab} from '@components/solidJsTabs/tabs';
import {toastNew} from '@components/toast';
import ListenerSetter from '@helpers/listenerSetter';
import {subscribeOn} from '@helpers/solid/subscribeOn';
import appImManager from '@lib/appImManager';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import appSidebarRight from '@components/sidebarRight';
import {showPeerReport} from '@components/popups/reportAd';
import {useFullPeer} from '@stores/fullPeers';
import {usePeer} from '@stores/peers';
import showShareContactPicker from './shareContact';
import {
  getUserProfileDataCenter,
  getUserProfileDialogCapabilities,
  getUserProfileDialogEntries,
  ProfileDialogSection
} from './userProfileDialogModel';
import {
  createUserProfileDialogController,
  getUserProfileDialogMoreActions
} from './userProfileDialogController';
import styles from './userProfileDialogSurface.module.scss';

const MEDIA_COUNTER_FILTERS = [{_: 'inputMessagesFilterPhotoVideo'}, {
  _: 'inputMessagesFilterDocument'
}, {
  _: 'inputMessagesFilterUrl'
}, {
  _: 'inputMessagesFilterRoundVoice'
}];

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

function ProfileActionButton(props) {
  return (<button ref={props.ref} type="button" class={styles.action} onClick={props.onClick} disabled={props.disabled} aria-label={props.label?.textContent}>
    <IconTsx icon={props.icon} class={styles.actionIcon}/>
    <span class={styles.actionLabel}>{props.label}</span>
  </button>);
}

export function UserProfileDialogActions(props) {
  const peer = usePeer(props.peerId);
  const fullPeer = useFullPeer(props.peerId);
  const listenerSetter = new ListenerSetter();
  const [isContact, {refetch: refetchContact}] = createResource(() => props.peerId, () => {
    return rootScope.managers.appPeersManager.isContact(props.peerId);
  });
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
  const toggleMute = async() => {
    await controller.toggleMute(!muted());
    refetchMuted();
  };
  const moreButtons = getUserProfileDialogMoreActions().map((item) => ({
    icon: item.icon,
    text: item.text,
    onClick: () => controller[item.action](),
    verify: () => capabilities()[item.capability]
  }));
  let moreButton;
  onMount(() => {
    ButtonMenuToggle({
      container: moreButton,
      direction: 'bottom-left',
      buttons: moreButtons,
      listenerSetter
    });
  });
  onCleanup(() => listenerSetter.removeAll());
  subscribeOn(rootScope)('contacts_update', refetchContact);

  return (<div class={styles.actions} data-testid="profile-primary-actions">
    <ProfileActionButton icon="message" label={i18n('Message')} onClick={controller.message} disabled={!capabilities().message}/>
    <ProfileActionButton icon={muted() ? 'unmute' : 'mute'} label={i18n(muted() ? 'ChatList.Context.Unmute' : 'ChatList.Context.Mute')} onClick={toggleMute}/>
    <Show when={capabilities().call} fallback={<ProfileActionButton icon="phone" label={i18n('Call')} disabled/>}>
      <ProfileActionButton icon="phone" label={i18n('Call')} onClick={controller.call}/>
    </Show>
    <ProfileActionButton ref={(element) => moreButton = element} icon="more" label={i18n('More')}/>
  </div>);
}

export function UserProfileDialogSections(props) {
  const peer = usePeer(props.peerId);
  const fullPeer = useFullPeer(props.peerId);
  const [mediaCount] = createResource(() => props.peerId, async(peerId) => {
    const counters = await rootScope.managers.appMessagesManager.getSearchCounters(
      peerId,
      MEDIA_COUNTER_FILTERS
    );
    return counters.reduce((total, counter) => total + counter.count, 0);
  });
  const entries = createMemo(() => getUserProfileDialogEntries({
    fullUser: fullPeer(),
    mediaCount: mediaCount()
  }));
  const entry = (section) => entries().find((item) => item.section === section);
  const dataCenter = createMemo(() => getUserProfileDataCenter(peer, fullPeer()));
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
  const controller = props.controller || createProductionController(props.peerId, props.close);

  return (<>
    <Show when={fullPeer()} fallback={<div class={styles.loading} data-testid="profile-sections-loading">
      <div class={styles.loadingLine}/>
      <div class={styles.loadingLine}/>
    </div>}>
      <Show when={dataCenter()}>
        <Section noDelimiter>
          <Row class={styles.sectionRow}>
            <Row.Icon icon="info"/>
            <Row.Title>{i18n('Profile.DataCenterValue', [dataCenter()])}</Row.Title>
            <Row.Subtitle>{i18n('Profile.DataCenter')}</Row.Subtitle>
          </Row>
        </Section>
      </Show>
      <Section noDelimiter>
        <Show when={capabilities().addContact}>
          <Row class={styles.dedicatedAction} clickable={controller.addContact} tabIndex={0} aria-label={i18n('AddContact').textContent}>
            <Row.Icon icon="adduser"/>
            <Row.Title>{i18n('AddContact')}</Row.Title>
          </Row>
        </Show>
        <Show when={entry(ProfileDialogSection.posts)?.visible}>
          <Row class={styles.sectionRow} clickable={() => controller.openSection(ProfileDialogSection.posts)} tabIndex={0} aria-label={i18n('ProfileStories').textContent}>
            <Row.Icon icon="story"/>
            <Row.Title>{i18n('ProfileStories')}</Row.Title>
            <Row.Subtitle>{entry(ProfileDialogSection.posts).count}</Row.Subtitle>
            <Row.RightContent><IconTsx icon="next"/></Row.RightContent>
          </Row>
        </Show>
        <Show when={entry(ProfileDialogSection.sharedMedia)?.visible}>
          <Row class={styles.sectionRow} clickable={() => controller.openSection(ProfileDialogSection.sharedMedia)} tabIndex={0} aria-label={i18n('PeerInfo.SharedMedia').textContent}>
            <Row.Icon icon="image"/>
            <Row.Title>{i18n('PeerInfo.SharedMedia')}</Row.Title>
            <Row.Subtitle>{i18n('Profile.ItemsCount', [entry(ProfileDialogSection.sharedMedia).count])}</Row.Subtitle>
            <Row.RightContent><IconTsx icon="next"/></Row.RightContent>
          </Row>
        </Show>
        <Show when={entry(ProfileDialogSection.commonGroups)?.visible}>
          <Row class={styles.sectionRow} clickable={() => controller.openSection(ProfileDialogSection.commonGroups)} tabIndex={0} aria-label={i18n('CommonGroups', [entry(ProfileDialogSection.commonGroups).count]).textContent}>
            <Row.Icon icon="group"/>
            <Row.Title>{i18n('CommonGroups', [entry(ProfileDialogSection.commonGroups).count])}</Row.Title>
            <Row.RightContent><IconTsx icon="next"/></Row.RightContent>
          </Row>
        </Show>
      </Section>
      <Show when={capabilities().block || capabilities().unblock}>
        <Section noDelimiter>
          <Row class={styles.dangerAction} clickable={capabilities().block ? controller.block : controller.unblock} tabIndex={0} aria-label={i18n(capabilities().block ? 'BlockUser' : 'Unblock').textContent}>
            <Row.Icon icon={capabilities().block ? 'lock' : 'lockoff'}/>
            <Row.Title>{i18n(capabilities().block ? 'BlockUser' : 'Unblock')}</Row.Title>
          </Row>
        </Section>
      </Show>
    </Show>
  </>);
}
