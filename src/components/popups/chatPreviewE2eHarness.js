import backend from '@backend';
import ChatPreviewPopup from '@components/popups/ChatPreviewPopup.vue';
import {applyChatPreviewGeometry, getChatPreviewGeometry} from '@components/popups/chatPreviewModel';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';

export function mountChatPreviewE2E() {
  const calls = [];
  const launcher = document.createElement('button');
  launcher.dataset.testid = 'chat-preview-launcher';
  launcher.textContent = 'Open preview';
  document.body.append(launcher);
  let activePopup;

  Object.assign(backend.chats, {getChat: async() => undefined});
  Object.assign(backend.users, {getUser: async() => ({first_name: 'Ada', last_name: 'Lovelace', pFlags: {}})});
  Object.assign(backend.dialogs, {getForumTopic: async() => undefined});

  function sessionFactory({backgroundHost, chatHost, controller, options}) {
    if(options.error) throw new Error('Preview unavailable');
    const geometry = getChatPreviewGeometry({
      anchor: options.anchor,
      mobile: options.mobile,
      viewportHeight: window.innerHeight,
      viewportWidth: window.innerWidth
    });
    applyChatPreviewGeometry(controller.container, geometry);
    backgroundHost.style.background = 'linear-gradient(#91b7d8, #d5e4ef)';
    const chat = document.createElement('div');
    chat.className = 'chat chat-preview active';
    if(options.empty) {
      const empty = document.createElement('p');
      empty.dataset.testid = 'chat-preview-empty';
      empty.textContent = 'No messages here yet';
      chat.append(empty);
    } else {
      const message = document.createElement('article');
      message.dataset.testid = 'chat-preview-message';
      message.textContent = 'Release notes';
      const media = document.createElement('img');
      media.alt = 'Preview media';
      media.dataset.testid = 'chat-preview-media';
      media.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
      const unread = document.createElement('button');
      unread.dataset.testid = 'chat-preview-unread';
      unread.textContent = 'Mark as read';
      unread.addEventListener('click', () => calls.push('mark-read'));
      chat.append(message, media, unread);
    }
    chatHost.append(chat);
    return {
      beforeDestroy: () => calls.push('before-destroy'),
      destroy: () => calls.push('destroy')
    };
  }

  function show({empty = false, error = false, mobile = false, rtl = false} = {}) {
    activePopup?.forceHide();
    activePopup = createVuePopup({
      animateApp: false,
      className: `popup-chat-preview${mobile ? '' : ' no-overlay'}`,
      layoutComponent: ChatPreviewPopup,
      layoutProps: {
        options: {
          anchor: {left: 16, right: mobile ? window.innerWidth : 280, x: 280, y: 240},
          empty,
          error,
          mobile,
          peerId: 7..toPeerId()
        },
        sessionFactory
      },
      navigation: false,
      rtl,
      testId: 'fixture-chat-preview',
      titleLangKey: 'ChatList.Context.Preview'
    });
    activePopup.show(false);
    return activePopup;
  }

  const state = {
    calls,
    launcher,
    show,
    destroy() {
      activePopup?.forceHide();
      document.querySelectorAll('.vue-popup-host').forEach((host) => host.remove());
      launcher.remove();
      delete window.__chatPreviewE2E;
    }
  };
  window.__chatPreviewE2E = state;
  return state;
}
