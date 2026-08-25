import {createVuePopup, withCancelButton} from '@components/popups/vuePopupLifecycle';
import PopupMute from '@components/popups/mute';
import PopupSendNow from '@components/popups/sendNow';

export function mountGenericPopupsE2E() {
  const calls = [];
  let failMute = true;
  let resolveSend;
  const launcher = document.createElement('button');
  launcher.textContent = 'Open popup';
  launcher.dataset.testid = 'popup-launcher';
  document.body.append(launcher);
  const managers = {
    appMessagesManager: {
      mutePeer: async({muteUntil}) => {
        calls.push(`mute:${muteUntil}`);
        if(failMute) throw new Error('Mute failed');
      },
      sendScheduledMessages: () => new Promise((resolve) => resolveSend = resolve)
    }
  };

  function showConfirmation(options = {}) {
    const popup = createVuePopup({
      animateApp: false,
      buttons: withCancelButton([{
        id: 'confirm',
        text: 'Confirm',
        testId: 'fixture-confirm',
        callback: (_, checked) => {
          calls.push(`confirm:${[...checked].join(',')}`);
        }
      }]),
      checkboxes: options.checkbox ? [{text: 'DeleteForAll', label: 'Delete for all'}] : [],
      description: 'Confirm this action',
      navigation: false,
      rtl: !!options.rtl,
      showAvatar: false,
      testId: 'fixture-popup',
      title: 'Confirmation'
    });
    popup.show(false);
    return popup;
  }

  const state = {
    calls,
    launcher,
    showConfirmation,
    showMute() {
      return new PopupMute(42, undefined, undefined, {
        animateApp: false,
        managers,
        navigation: false,
        showAvatar: false,
        testId: 'mute-popup'
      });
    },
    showSendNow() {
      return new PopupSendNow(42, [7, 8], () => calls.push('send:confirm'), {
        animateApp: false,
        managers,
        navigation: false,
        testId: 'send-now-popup'
      });
    },
    allowMute() {
      failMute = false;
    },
    resolveSend() {
      resolveSend?.();
    },
    destroy() {
      document.querySelectorAll('.vue-popup-host').forEach((host) => host.remove());
      launcher.remove();
      delete window.__genericPopupsVueE2E;
    }
  };
  window.__genericPopupsVueE2E = state;
  return state;
}
