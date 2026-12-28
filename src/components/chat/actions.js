import {mountVueRegion, VueRegionMode} from '@/vue';
import ChatActionsPlate from '@/vue/chat/ChatActionsPlate.vue';
import fromLocalThenFetch from '@helpers/fromLocalThenFetch';
import {getCachedPeerSettings, peerSettingsStore} from '@stores/chatQueries';
import confirmationPopup from '@components/confirmationPopup';
import {createTopbarPlate} from '@components/chat/topbarPlate';

export default function createChatActionsPlate(topbar, chat, managers, peerSettingsConsumer) {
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
      // The existing action surface intentionally leaves error presentation to the manager/toast layer.
    }
    disabled = false;
    publish();
  };

  const actions = [{
    key: 'autoarchived',
    onClick: () => freeze(managers.appMessagesManager.editPeerFolders([currentPeerId], 0))
  }, {
    key: 'block_contact',
    onClick: () => topbar.blockUser(activeActions.some((action) => action.key === 'report_spam'), true, (promise) => freeze(promise)),
    danger: true
  }, {
    key: 'add_contact',
    onClick: () => topbar.addContact()
  }, {
    key: 'report_spam',
    onClick: async() => {
      const peerId = currentPeerId;
      if(peerId.isUser()) {
        actions.find((action) => action.key === 'block_contact').onClick();
        return;
      }
      await confirmationPopup({
        titleLangKey: 'Chat.Confirm.ReportSpam.Header',
        descriptionLangKey: await managers.appPeersManager.isBroadcast(peerId) ? 'Chat.Confirm.ReportSpam.Channel' : 'Chat.Confirm.ReportSpam.Group',
        button: {langKey: 'ReportChat'}
      });
      freeze(Promise.all([
        managers.appMessagesManager.reportSpam(peerId),
        managers.appChatsManager.leave(peerId.toChatId())
      ]));
    },
    danger: true
  }];

  const onClose = () => {
    if(currentPeerId !== undefined) managers.appProfileManager.hidePeerSettingsBar(currentPeerId);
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
    const supportedActions = settings?.pFlags ? actions.filter((action) => settings.pFlags[action.key]) : [];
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
