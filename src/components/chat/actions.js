import {i18n} from '@lib/langPack';
import fromLocalThenFetch from '@helpers/fromLocalThenFetch';
import {getCachedPeerSettings, getPeerSettingsAccessor} from '@stores/chatQueries';
import ripple from '@components/ripple';
import confirmationPopup from '@components/confirmationPopup';
import {createNativeTopbarPlate, createNativeTopbarCloseButton} from '@components/chat/topbarPlate';

const LANG_KEY_MAP = {
  add_contact: 'AddContact',
  autoarchived: 'Unarchive',
  block_contact: 'BlockUser',
  report_spam: 'DeleteReportSpam'
};

function createActionsBody({buttons, disabled, onClose}) {
  const body = document.createElement('div');
  body.className = 'pinned-container-wrapper pinned-actions-wrapper';
  const buttonsContainer = document.createElement('div');
  buttonsContainer.className = 'pinned-actions-buttons';
  body.append(buttonsContainer);

  const utils = document.createElement('div');
  utils.className = 'pinned-container-wrapper-utils pinned-actions-wrapper-utils';
  utils.append(createNativeTopbarCloseButton({modifier: 'actions', onClick: onClose}));
  body.append(utils);

  const update = (nextButtons, nextDisabled) => {
    buttonsContainer.replaceChildren();
    buttonsContainer.classList.toggle('hide', !nextButtons?.length);
    buttonsContainer.classList.toggle('is-disabled', nextDisabled);
    nextButtons?.forEach((action, index) => {
      const button = document.createElement('div');
      const total = nextButtons.length;
      button.className = ['pinned-actions-button', action.danger ? 'danger' : 'primary', total > 1 ? 'half' : '', total > 1 ? (index === 0 ? 'is-first' : 'is-last') : ''].filter(Boolean).join(' ');
      button.append(i18n(LANG_KEY_MAP[action.key]));
      button.addEventListener('click', () => action.onClick());
      ripple(button);
      buttonsContainer.append(button);
    });
  };

  update(buttons, disabled);
  return {body, update};
}

export default function createChatActionsPlate(topbar, chat, managers, peerSettingsConsumer) {
  let currentPeerId;
  let activeActions = [];
  let currentButtons = [];
  let disabled = false;
  let updateBody;

  const freeze = async(promise) => {
    disabled = true;
    updateBody?.(currentButtons, disabled);
    try {
      await promise;
    } catch(error) {
      // The existing action surface intentionally leaves error presentation to the manager/toast layer.
    }
    disabled = false;
    updateBody?.(currentButtons, disabled);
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

  const plate = createNativeTopbarPlate({
    modifier: 'actions',
    height: 52,
    onVisibilityChange: () => topbar.setFloating(),
    render: () => {
      const result = createActionsBody({buttons: currentButtons, disabled, onClose});
      updateBody = result.update;
      return result.body;
    }
  });

  function unsetOwn(peerId) {
    currentPeerId = peerId;
    activeActions = [];
    currentButtons = [];
    updateBody?.(currentButtons, disabled);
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
      updateBody?.(currentButtons, disabled);
      plate.setHidden(false);
      chat.bubbles.setPeerSettings(peerId, settings);
      peerSettingsCallback?.();
    };
  };

  const setPeerId = (peerId) => {
    const painted = fromLocalThenFetch(getCachedPeerSettings(peerId), () => getPeerSettingsAccessor(peerId).request());
    return {cached: painted.cached, result: painted.result.then((peerSettings) => set(peerId, peerSettings))};
  };

  return { ...plate, set, unset, setPeerId };
}
