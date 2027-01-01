import * as chatView from '@components/chat/chat/view';
import Chat from '@components/chat/chat';
import {ChatType} from '@components/chat/chatType';
import mountChatPreviewBackground from '@components/popups/chatPreviewBackground';
import {
  applyChatPreviewGeometry,
  getChatPreviewGeometry,
  getChatPreviewUnreadAction
} from '@components/popups/chatPreviewModel';
import {bindActiveWindowListener, getAppWindow, onAppWindowChange} from '@helpers/appWindow';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import ListenerSetter from '@helpers/listenerSetter';
import mediaSizes from '@helpers/mediaSizes';
import replaceContent from '@helpers/dom/replaceContent';
import appImManager from '@lib/appImManager';
import {i18n} from '@lib/langPack';
import {getDialog as getCachedDialog} from '@stores/dialogs';
import isDialogUnread from '@helpers/dialogs/isDialogUnread';
import backend, {BACKEND_EVENTS} from '@backend';

export function createChatPreviewSession({backgroundHost, chatHost, controller, options}) {
  const listenerSetter = new ListenerSetter();
  const chat = new Chat(appImManager, false, {sharedMedia: true});
  let backgroundDispose;
  let resizeDispose;
  let windowChangeDispose;
  let observer;

  chat.isPreview = true;
  chat.isStandalone = true;
  chat.onPreviewClose = () => controller.hide();
  chat.setType(ChatType.Chat);
  chat.recomputePaddings();
  chat.container.classList.add('chat-preview', 'active');
  chatHost.append(chat.container);

  applyGeometry();
  chat.init(chatView);
  chat.setPeer({
    peerId: options.peerId,
    threadId: options.threadId,
    monoforumThreadId: options.monoforumThreadId,
    lastMsgId: options.lastMsgId
  });
  injectMarkUnreadButton();
  backgroundDispose = mountChatPreviewBackground({chat, element: backgroundHost, peerId: options.peerId});
  resizeDispose = bindActiveWindowListener((activeWindow) => activeWindow, 'resize', () => controller.hide());
  windowChangeDispose = onAppWindowChange(() => controller.hide());

  function applyGeometry() {
    const appWindow = getAppWindow();
    const viewportWidth = appWindow.innerWidth || appWindow.document.documentElement.clientWidth;
    const viewportHeight = appWindow.innerHeight || appWindow.document.documentElement.clientHeight;
    const geometry = getChatPreviewGeometry({
      anchor: options.anchor,
      mobile: options.mobile ?? mediaSizes.isMobile,
      viewportHeight,
      viewportWidth
    });
    applyChatPreviewGeometry(controller.container, geometry);
  }

  function getDialog() {
    return backend.dialogs.get({
      peerId: options.peerId,
      threadId: options.threadId || options.monoforumThreadId || undefined
    });
  }

  function injectMarkUnreadButton() {
    const plateCenter = chat.container.querySelector('.chat-input-control .chat-input-plate-center');
    if(!plateCenter) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.classList.add(
      'btn-primary',
      'btn-transparent',
      'text-bold',
      'chat-input-control-button',
      'chat-input-plate-button'
    );
    button.dataset.testid = 'chat-preview-unread';
    plateCenter.append(button);

    const keepOnlyPreviewButton = () => {
      plateCenter.querySelectorAll(':scope > button').forEach((candidate) => {
        if(candidate !== button && !candidate.classList.contains('hide')) candidate.classList.add('hide');
      });
    };
    keepOnlyPreviewButton();
    observer = new MutationObserver(keepOnlyPreviewButton);
    observer.observe(plateCenter, {
      attributeFilter: ['class'],
      attributes: true,
      childList: true
    });

    let currentKey;
    let refreshVersion = 0;
    const setLabel = (key) => {
      if(key === currentKey) return;
      currentKey = key;
      replaceContent(button, i18n(key));
    };
    const refresh = async() => {
      const version = ++refreshVersion;
      try {
        const dialog = await getDialog();
        if(!dialog || !controller.middleware() || version !== refreshVersion) return;
        const unread = await isDialogUnread(dialog);
        if(controller.middleware() && version === refreshVersion) {
          setLabel(unread ? 'MarkAsRead' : 'MarkAsUnread');
        }
      } catch{
        // Ignore transient/deleted-peer errors while refreshing preview unread state.
      }
    };
    const cachedDialog = !options.threadId && !options.monoforumThreadId ?
      getCachedDialog(options.peerId) :
      undefined;
    if(cachedDialog) {
      const initialUnread = backend.model.dialog.isUnread(cachedDialog);
      setLabel(initialUnread ? 'MarkAsRead' : 'MarkAsUnread');
    }
    void refresh();
    listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_UNREAD, ({peerId}) => {
      if(peerId === options.peerId) void refresh();
    }));
    listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOGS_MULTIUPDATE, (dialogs) => {
      if(dialogs?.has?.(options.peerId)) void refresh();
    }));
    attachClickEvent(button, async() => {
      try {
        const dialog = await getDialog();
        if(!dialog) return;
        const unread = await isDialogUnread(dialog);
        const action = getChatPreviewUnreadAction({...options, dialog, isUnread: unread});
        if(action?.method === 'setUnreadMark') await backend.dialogs.setUnreadMark(action.params);
        else if(action?.method === 'markRead') await backend.messages.markRead(action.params);
      } catch{
        // Ignore unread toggle failure on unavailable dialogs.
      }
    }, {listenerSetter});
  }

  return {
    beforeDestroy() {
      chat.beforeDestroy();
    },
    destroy() {
      listenerSetter.removeAll();
      observer?.disconnect();
      resizeDispose?.();
      windowChangeDispose?.();
      backgroundDispose?.();
      chat.destroy();
    }
  };
}
