import mediaSizes from '@helpers/mediaSizes';
import {bindActiveWindowListener, getOverlayRoot} from '@helpers/appWindow';
import {ChatType} from '@components/chat/chatType';
import PopupNewMedia, {getCurrentNewMediaPopup} from '@components/popups/newMedia';
import MarkupTooltip from '@components/chat/markupTooltip';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import SetTransition from '@components/singleTransition';
import ChatDragAndDrop from '@components/chat/dragAndDrop';
import cancelEvent from '@helpers/dom/cancelEvent';
import {toastNew} from '@components/toast';
import MEDIA_MIME_TYPES_SUPPORTED from '@environment/mediaMimeTypesSupport';
import IMAGE_MIME_TYPES_SUPPORTED from '@environment/imageMimeTypesSupport';
import overlayCounter from '@helpers/overlayCounter';
import appDialogsManager from '@lib/appDialogsManager';
import getFilesFromEvent from '@helpers/files/getFilesFromEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import partition from '@helpers/array/partition';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import getSelectedNodes from '@helpers/dom/getSelectedNodes';
import {canUploadAsWhenEditing} from '@components/chat/utils';
import showDatePickerPopup from '@components/popups/datePicker';
import {APP_TABS, isDataTransferFiles} from '@lib/appImManager/shared';
import backend from '@backend';
import {ChatRight} from '@backend/model';

export const listenersAndDndMethods = {
  init() {
    // Follow the active app window so paste-to-send keeps working in a Document PiP window.
    bindActiveWindowListener((w) => w.document, 'paste', this.onDocumentPaste, true);
    this.attachDragAndDropListeners();
    MarkupTooltip.getInstance().handleSelection();
    MarkupTooltip.showDatePickerPopup = showDatePickerPopup;
  },

  attachKeydownListener() {
    const IGNORE_KEYS = new Set(['Meta', 'Control', 'Escape']);
    const onKeyDown = async(e) => {
      const key = e.key;
      const isSelectionCollapsed = document.getSelection().isCollapsed;
      if(
        e.defaultPrevented ||
        overlayCounter.isOverlayActive ||
        IGNORE_KEYS.has(key) ||
        !e.isTrusted // * ignore synthetic events
      ) {
        return;
      }
      const target = e.target;
      const isTargetAnInput = (target.tagName === 'INPUT' && !['checkbox', 'radio'].includes(target.type)) || target.isContentEditable;
      const chat = this.chat;
      // Hand keyboard focus to the bubbles scroll container so the browser scrolls it natively.
      const handoffScroll = () => {
        const container = chat?.bubbles?.scrollable?.container;
        if(container && document.activeElement !== container) {
          container.focus({preventScroll: true});
        }
      };
      if(this.isShiftLockShortcut && e.shiftKey) {
        return;
      }
      if((key.startsWith('Arrow') || (e.shiftKey && key === 'Shift')) && !isSelectionCollapsed) {
        return;
      } else if(e.code === 'KeyC' && (e.ctrlKey || e.metaKey) && !isTargetAnInput) {
        return;
      } else if(
        (key === 'PageUp' || key === 'PageDown') &&
        !isTargetAnInput &&
        !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey
      ) {
        handoffScroll();
        return;
      } else if((key === 'ArrowUp' || key === 'ArrowDown') && this.chat?.type !== ChatType.Scheduled) {
        // In chats/channels where the user can't post, let ArrowUp/Down scroll the chat instead.
        if(chat?.input && !chat.input.canSendPlain()) {
          handoffScroll();
          return;
        }
        if(!appDialogsManager.contextMenu?.hasAddToFolderOpen() && !chat?.input?.editMsgId) {
          const forReply = e.metaKey || e.ctrlKey;
          if(!forReply && !chat?.input?.isInputEmpty()) {
            return;
          }
          const up = key === 'ArrowUp';
          const {replyToMsgId} = this.chat.input;
          const {peerId, threadId} = this.chat;
          if((!forReply && !up) || (forReply && !up && !replyToMsgId)) {
            return;
          }
          cancelEvent(e);
          const middleware = this.chat.bubbles.getMiddleware();
          if(forReply && !(await chat.canSend())) {
            return;
          }
          if(!middleware()) {
            return;
          }
          backend.messages.getFirstMessageToEdit({
            peerId,
            threadId,
            forReply,
            mid: forReply ? replyToMsgId : undefined,
            up
          }).then(async(message) => {
            if(chat !== this.chat || !middleware()) {
              return;
            }
            if(!message) {
              if(forReply && chat.input.replyToMsgId === replyToMsgId) {
                chat.input.onHelperCancel();
              }
              return;
            }
            if(forReply) {
              const bubble = chat.bubbles.getBubble(message.peerId, message.mid);
              await chat.input.initMessageReply(chat.input.getChatInputReplyToFromMessage(message));
              if(bubble) {
                chat.bubbles.scrollToBubble(bubble, 'center');
                chat.bubbles.highlightBubble(bubble);
              } else {
                chat.setMessageId({
                  lastMsgId: message.mid,
                  lastMsgPeerId: message.peerId
                });
              }
            } else {
              chat.input.initMessageEditing(message.mid);
            }
          });
        }
        return;
      } else if(key === 'ArrowDown') {
        return;
      }
      if(
        chat?.input?.messageInput &&
        target !== chat.input.messageInput &&
        !isTargetAnInput &&
        !IS_TOUCH_SUPPORTED &&
        (!mediaSizes.isMobile || this.tabId === APP_TABS.CHAT) &&
        !chat.selection.isSelecting &&
        !chat.input.recording &&
        chat.input.messageInput.isContentEditable
      ) {
        chat.input.passEventToInput(e);
      }
    };
    // Follow the active app window so the global "type anywhere -> focus input" + shortcut handler
    // keeps firing when the client is popped into a Document PiP window.
    bindActiveWindowListener((w) => w.document.body, 'keydown', onKeyDown);
  },

  // * restrict copying no forwards content
  attachCopyListener() {
    // Follow the active app window so the restricted-copy guard still fires in a Document PiP window
    bindActiveWindowListener((w) => w.document, 'copy', (e) => {
      let peerId;
      const nodes = getSelectedNodes();
      const foundRestrictedNode = nodes.some((node) => {
        let element = node;
        if(node.nodeType !== node.ELEMENT_NODE) {
          element = node.parentElement;
        }
        if(!findUpClassName(element, 'no-forwards')) {
          return false;
        }
        const bubble = findUpClassName(element, 'bubble');
        if(!bubble) {
          return false;
        }
        peerId = bubble.dataset.peerId.toPeerId();
        return true;
      });
      if(foundRestrictedNode) {
        e.preventDefault();
        let langPackKey;
        if(peerId.isUser()) {
          langPackKey = 'CopyRestricted.User';
        } else {
          const chat = backend.chats.peekChat(peerId.toChatId());
          langPackKey = backend.model.peer.isBroadcast(chat) ?
            'CopyRestricted.Channel' :
            'CopyRestricted.Group';
        }
        toastNew({langPackKey});
      }
    });
  },

  attachDragAndDropListeners() {
    const log = this.log.bindPrefix('dragAndDrop');
    const debug = false;
    const drops = [];
    const mediaDrops = [];
    let mounted = false, lastDialogElement;
    function clearLastDialogElement() {
      if(!lastDialogElement) {
        return;
      }
      lastDialogElement.classList.remove('is-dragover');
      lastDialogElement = undefined;
    }
    const toggle = async(e, mount) => {
      if(mount === mounted) {
        return;
      }
      const isFiles = isDataTransferFiles(e.dataTransfer);
      const newMediaPopup = getCurrentNewMediaPopup();
      const types = await getFilesFromEvent(e, true);
      if(mount) {
        if(!isFiles || (!(await this.canDrag()) && !newMediaPopup)) { // * skip dragging text case
          mount = false;
        }
        if(mount === mounted) {
          return;
        }
      }
      const rights = await PopupNewMedia.canSend(Object.assign({}, this.chat.getMessageSendingParams(), {onlyVisible: true}));
      const _dropsContainer = newMediaPopup ? mediaDropsContainer : dropsContainer;
      const _drops = newMediaPopup ? mediaDrops : drops;
      if(mount && !_drops.length) {
        const force = isFiles && !types.length; // * can't get file items not from 'drop' on Safari
        // * a .mov counts as media — it gets converted to mp4 in the send popup
        const [foundMedia, foundDocuments] = partition(types, (t) => MEDIA_MIME_TYPES_SUPPORTED.has(t) || t === 'video/quicktime');
        const [foundPhotos, foundVideos] = partition(foundMedia, (t) => IMAGE_MIME_TYPES_SUPPORTED.has(t));
        if(!rights[ChatRight.SEND_DOCUMENTS]) {
          foundDocuments.length = 0;
        } else {
          foundDocuments.push(...foundMedia);
        }
        if(!rights[ChatRight.SEND_PHOTOS]) {
          foundPhotos.forEach((mimeType) => indexOfAndSplice(foundMedia, mimeType));
          foundPhotos.length = 0;
        }
        if(!rights[ChatRight.SEND_VIDEOS]) {
          foundVideos.forEach((mimeType) => indexOfAndSplice(foundMedia, mimeType));
          foundVideos.length = 0;
        }
        log('drag files', types, foundMedia, foundDocuments, foundPhotos, foundVideos);
        if(newMediaPopup) {
          newMediaPopup.appendDrops(_dropsContainer);
          const length = (rights[ChatRight.SEND_DOCUMENTS] ? [foundDocuments] : [foundPhotos, foundVideos]).reduce((acc, v) => acc + v.length, 0);
          if(length || force) {
            _drops.push(new ChatDragAndDrop(_dropsContainer, {
              header: 'Preview.Dragging.AddItems',
              headerArgs: [length],
              onDrop: (e) => {
                toggle(e, false);
                log('drop', e);
                this.onDocumentPaste(e, 'document');
              }
            }));
          }
        } else {
          const canDragMediaWhenEditing = canUploadAsWhenEditing({message: this.chat.input?.editMessage, asWhat: 'media'});
          const canDragDocumentWhenEditing = canUploadAsWhenEditing({message: this.chat.input?.editMessage, asWhat: 'document'});
          if(canDragDocumentWhenEditing && (foundDocuments.length || force)) {
            _drops.push(new ChatDragAndDrop(_dropsContainer, {
              icon: 'dragfiles',
              header: 'Chat.DropTitle',
              subtitle: 'Chat.DropAsFilesDesc',
              onDrop: (e) => {
                toggle(e, false);
                log('drop', e);
                this.onDocumentPaste(e, 'document');
              }
            }));
          }
          if(canDragMediaWhenEditing && (foundMedia.length || force)) {
            _drops.push(new ChatDragAndDrop(_dropsContainer, {
              icon: 'dragmedia',
              header: 'Chat.DropTitle',
              subtitle: 'Chat.DropQuickDesc',
              onDrop: (e) => {
                toggle(e, false);
                log('drop', e);
                this.onDocumentPaste(e, 'media');
              }
            }));
          }
          this.chat.container.append(_dropsContainer);
        }
      }
      SetTransition({
        element: _dropsContainer,
        className: 'is-visible',
        forwards: mount,
        duration: 200,
        onTransitionEnd: () => {
          if(!mount) {
            _drops.forEach((drop) => {
              drop.destroy();
            });
            _drops.length = 0;
          }
        }
      });
      if(mount) {
        _drops.forEach((drop) => {
          drop.setPath();
        });
      } else {
        counter = 0;
        clearTimeout(dragTimeout);
        clearLastDialogElement();
      }
      getOverlayRoot().classList.toggle('is-dragging', mount);
      mounted = mount;
    };
    let counter = 0;
    let dragTimeout;
    bindActiveWindowListener((w) => w.document.body, 'dragenter', (e) => {
      debug && log('dragenter', e, counter);
      ++counter;
    });
    bindActiveWindowListener((w) => w.document.body, 'dragover', (e) => {
      debug && log('dragover', e);
      toggle(e, true);
      cancelEvent(e);
      clearTimeout(dragTimeout);
      dragTimeout = window.setTimeout(() => {
        counter = 0;
        toggle(e, false);
      }, 500);
      const target = e.target;
      const dialogElement = findUpClassName(target, 'chatlist-chat');
      if(dialogElement && !dialogElement.dataset.communityId) {
        if(lastDialogElement !== dialogElement) {
          dialogElement.classList.add('is-dragover');
          lastDialogElement = dialogElement;
        }
      } else {
        clearLastDialogElement();
      }
    });
    bindActiveWindowListener((w) => w.document.body, 'dragleave', (e) => {
      debug && log('dragleave', e, counter);
      if(--counter === 0) {
        toggle(e, false);
      }
      clearLastDialogElement();
    });
    bindActiveWindowListener((w) => w.document.body, 'drop', async(e) => {
      debug && log('body drop', e, counter);
      if(lastDialogElement) {
        cancelEvent(e);
        const files = await getFilesFromEvent(e);
        this.setPeer({
          peerId: lastDialogElement.dataset.peerId.toPeerId()
        }).then(() => {
          this.onDocumentPaste(e, undefined, files);
          clearLastDialogElement();
        });
      }
      toggle(e, false);
    });
    const dropsContainer = document.createElement('div');
    dropsContainer.classList.add('drops-container');
    const mediaDropsContainer = dropsContainer.cloneNode(true);
  },

  async canDrag(ephemeral = this.chat?.input?.isEphemeralComposerMode()) {
    const chat = this.chat;
    const peerId = chat?.peerId;
    const good = !(!peerId || overlayCounter.isOverlayActive || (!ephemeral && !(await chat.canSend(ChatRight.SEND_MEDIA))));
    if(good && !chat.input?.editMessage) {
      if(!ephemeral && (await this.chat.input.showSlowModeTooltipIfNeeded({
        element: this.chat.input.attachMenu
      }))) {
        return false;
      }
    }
    return good;
  }
};
