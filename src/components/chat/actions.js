import {PeerActionKind} from '@backend/model';
import {mountVueRegion, VueRegionMode} from '@/vue';
import ChatActionsPlate from '@/vue/chat/ChatActionsPlate.vue';
import fromLocalThenFetch from '@helpers/fromLocalThenFetch';
import {getCachedPeerSettings, peerSettingsStore} from '@stores/chatQueries';
import PeerTitle from '@components/peerTitle';
import {toastNew} from '@components/toast';
import confirmationPopup, {ignoreConfirmationCancel} from '@components/confirmationPopup';
import {createTopbarPlate} from '@components/chat/topbarPlate';
import backend from '@backend';

export default function createChatActionsPlate(topbar, chat, peerSettingsConsumer) {
  let currentPeerId;
  let activeActions = [];
  let currentButtons = [];
  let disabled = false;
  let snapshot = {buttons: [], disabled: false};
  const subscribers = new Set();

  const publish = () => {
    snapshot = {buttons: currentButtons, disabled};
    subscribers.forEach((subscriber) => subscriber(snapshot));
  };

  const controller = {
    getSnapshot: () => snapshot,
    subscribe(subscriber) {
      subscribers.add(subscriber);
      return () => subscribers.delete(subscriber);
    }
  };

  const freeze = async(promise) => {
    disabled = true;
    publish();
    try {
      await promise;
    } catch(error) {
      toastNew({langPackKey: 'Error.AnError'});
    }
    disabled = false;
    publish();
  };

  const actions = [{
    key: PeerActionKind.SHARE_PHONE,
    available: () => backend.supports('contacts'),
    onClick: () => {
      const peerId = currentPeerId;
      return confirmationPopup({
        descriptionLangKey: 'Contact.SharePhoneConfirm',
        descriptionLangArgs: [new PeerTitle({peerId}).element],
        button: {langKey: 'NewContact.Exception.ShareMyPhoneNumber'}
      }).then(() => freeze(backend.contacts.sharePhone(peerId).then(() => {
        if(currentPeerId === peerId) unset(peerId);
        toastNew({langPackKey: 'Contact.PhoneShared'});
      })), ignoreConfirmationCancel);
    }
  }, {
    key: PeerActionKind.UNARCHIVE,
    onClick: () => freeze(backend.folders.movePeers([currentPeerId], 0))
  }, {
    key: PeerActionKind.BLOCK,
    onClick: () => topbar.blockUser(activeActions.some((action) => action.key === PeerActionKind.REPORT_SPAM), true, (promise) => freeze(promise)),
    danger: true
  }, {
    key: PeerActionKind.ADD_CONTACT,
    onClick: () => topbar.addContact()
  }, {
    key: PeerActionKind.REPORT_SPAM,
    onClick: async() => {
      const peerId = currentPeerId;
      if(peerId.isUser()) {
        actions.find((action) => action.key === PeerActionKind.BLOCK).onClick();
        return;
      }
      await confirmationPopup({
        titleLangKey: 'Chat.Confirm.ReportSpam.Header',
        descriptionLangKey: backend.model.peer.isBroadcastChannel(await backend.peers.get(peerId)) ? 'Chat.Confirm.ReportSpam.Channel' : 'Chat.Confirm.ReportSpam.Group',
        button: {langKey: 'ReportChat'}
      });
      freeze(Promise.all([
        backend.messages.reportSpam(peerId),
        backend.chats.leave(peerId)
      ]));
    },
    danger: true
  }];

  const onClose = () => {
    if(currentPeerId !== undefined) backend.profile.dismissPeerSettingsBar(currentPeerId);
    unsetOwn(currentPeerId);
  };

  const host = document.createElement('div');
  host.dataset.vueMountOwner = 'chat-actions-plate';
  host.style.display = 'contents';

  const plate = createTopbarPlate({
    modifier: 'actions',
    height: 52,
    onVisibilityChange: () => topbar.setFloating(),
    render: () => host
  });

  const mountHandle = mountVueRegion({
    component: ChatActionsPlate,
    target: host,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      controller,
      onClose
    }
  });

  function unsetOwn(peerId) {
    currentPeerId = peerId;
    activeActions = [];
    currentButtons = [];
    publish();
    plate.setHidden(true);
  }

  const unset = (peerId) => {
    unsetOwn(peerId);
    peerSettingsConsumer?.unset(peerId);
  };

  const set = (peerId, settings) => {
    const peerSettingsCallback = peerSettingsConsumer?.set(peerId, settings);
    const supportedActions = settings ? actions.filter((action) =>
      (!action.available || action.available()) && backend.model.peer.supportsAction(settings, action.key)) : [];
    if(!supportedActions.length) {
      return () => {
        unsetOwn(peerId);
        peerSettingsCallback?.();
      };
    }
    return () => {
      currentPeerId = peerId;
      activeActions = supportedActions;
      currentButtons = supportedActions.slice(0, 2);
      publish();
      plate.setHidden(false);
      chat.bubbles.setPeerSettings(peerId, settings);
      peerSettingsCallback?.();
    };
  };

  const setPeerId = (peerId) => {
    const painted = fromLocalThenFetch(getCachedPeerSettings(peerId), () => peerSettingsStore.request(peerId));
    return {cached: painted.cached, result: painted.result.then((peerSettings) => set(peerId, peerSettings))};
  };

  return {
    ...plate,
    set,
    unset,
    setPeerId,
    destroy() {
      mountHandle.unmount();
      subscribers.clear();
      host.remove();
      plate.destroy();
    }
  };
}
