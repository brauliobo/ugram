import {getOverlayRoot} from '@helpers/appWindow';
import findUpClassName from '@helpers/dom/findUpClassName';
import appImManager from '@lib/appImManager';
import {ButtonMenuSync} from '@components/buttonMenu';
import showForwardPopup from '@components/popups/forward';
import PopupDeleteMessages from '@components/popups/deleteMessages';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import {attachContextMenuListener} from '@helpers/dom/attachContextMenuListener';
import contextMenuController from '@helpers/contextMenuController';
import positionMenu from '@helpers/positionMenu';
import ChatContextMenu from '@components/chat/contextMenu';
import PopupElement from '@components/popups';
import {ChatType} from '@components/chat/chatType';
import copyMessageMediaWithFeedback from '@components/copyMessageMediaWithFeedback';

export default class SearchContextMenu {
  constructor(attachTo, searchSuper, listenerSetter) {
    this.attachTo = attachTo;
    this.searchSuper = searchSuper;
    this.listenerSetter = listenerSetter;

    this.onGotoClick = () => {
      appImManager.setInnerPeer({
        peerId: this.peerId,
        lastMsgId: this.mid,
        threadId: this.searchSuper.mediaTab.type === 'saved' ?
          this.searchSuper.searchContext.peerId :
          this.searchSuper.searchContext.threadId
      });
    };

    this.onCopyMediaClick = () => {
      copyMessageMediaWithFeedback({
        message: this.message,
        button: this.copyMediaButton
      });
    };

    this.onForwardClick = () => {
      if(this.searchSuper.selection.isSelecting) {
        simulateClickEvent(this.searchSuper.selection.selectionForwardBtn);
      } else {
        showForwardPopup({
          [this.peerId]: [this.mid]
        });
      }
    };

    this.onSelectClick = () => {
      this.searchSuper.selection.toggleByElement(this.target);
    };

    this.onClearSelectionClick = () => {
      this.searchSuper.selection.cancelSelection();
    };

    this.onDeleteClick = () => {
      if(this.searchSuper.selection.isSelecting) {
        simulateClickEvent(this.searchSuper.selection.selectionDeleteBtn);
      } else {
        PopupElement.createPopup(PopupDeleteMessages, this.peerId, [this.mid], ChatType.Chat);
      }
    };

    this.managers = searchSuper.managers;

    const onContextMenu = (e) => {
      if(this.init) {
        this.init();
        this.init = null;
      }
      let item;
      try {
        item = findUpClassName(e.target, 'search-super-item');
      } catch{}
      const isStory = !!findUpClassName(e.target, 'search-super-content-stories');
      if(isStory || !item) {
        return;
      }
      if(!('touches' in e)) {
        e.preventDefault();
      }
      if(this.element.classList.contains('active')) {
        return false;
      }
      if(!('touches' in e)) {
        e.cancelBubble = true;
      }
      void (async() => {
        this.target = item;
        this.peerId = item.dataset.peerId.toPeerId();
        this.mid = +item.dataset.mid;
        this.isSelected = searchSuper.selection.isMidSelected(this.peerId, this.mid);
        this.message = await this.managers.appMessagesManager.getMessageByPeer(this.peerId, this.mid);
        this.noForwards = searchSuper.selection.isSelecting ?
          this.searchSuper.selection.selectionForwardBtn.classList.contains('hide') :
          !(await this.managers.appMessagesManager.canForward(this.message));
        this.selectedMessages = searchSuper.selection.isSelecting ?
          await searchSuper.selection.getSelectedMessages() :
          undefined;
        const verified = await Promise.all(this.buttons.map(async(button) => {
          let good;
          if(this.searchSuper.selection.isSelecting && !button.withSelection) {
            good = false;
          } else {
            good = button.verify ? !!(await button.verify()) : true;
          }
          button.element.classList.toggle('hide', !good);
          return good;
        }));
        if(!verified.some(Boolean)) {
          return;
        }
        item.classList.add('menu-open');
        positionMenu(e, this.element);
        contextMenuController.openBtnMenu(this.element, () => {
          item.classList.remove('menu-open');
        });
      })();
    };

    attachContextMenuListener({
      element: attachTo,
      callback: onContextMenu,
      listenerSetter
    });
  }

  init() {
    this.buttons = [{
      icon: 'forward',
      text: 'Forward',
      onClick: this.onForwardClick,
      verify: () => !this.noForwards
    }, {
      icon: 'forward',
      text: 'Message.Context.Selection.Forward',
      onClick: this.onForwardClick,
      verify: () => this.searchSuper.selection.isSelecting && !this.noForwards,
      withSelection: true
    }, this.copyMediaButton = {
      icon: 'copy',
      text: 'MediaViewer.Context.Copy',
      onClick: this.onCopyMediaClick,
      verify: () => !this.searchSuper.selection.isSelecting &&
        ChatContextMenu.canCopyMedia(this.message, undefined, this.noForwards, this.attachTo),
      keepOpen: true
    }, {
      icon: 'download',
      text: 'MediaViewer.Context.Download',
      onClick: () => ChatContextMenu.onDownloadClick(this.message, this.noForwards, this.attachTo),
      verify: () => !this.searchSuper.selection.isSelecting &&
        ChatContextMenu.canDownload(this.message, undefined, this.noForwards, this.attachTo)
    }, {
      icon: 'download',
      text: 'Message.Context.Selection.Download',
      onClick: () => ChatContextMenu.onDownloadClick(this.selectedMessages, this.noForwards, this.attachTo),
      verify: () => this.searchSuper.selection.isSelecting &&
        ChatContextMenu.canDownload(this.selectedMessages, undefined, this.noForwards, this.attachTo),
      withSelection: true
    }, {
      icon: 'message',
      text: 'Message.Context.Goto',
      onClick: this.onGotoClick,
      withSelection: true
    }, {
      icon: 'select',
      text: 'Message.Context.Select',
      onClick: this.onSelectClick,
      verify: () => !this.isSelected,
      withSelection: true
    }, {
      icon: 'select',
      text: 'Message.Context.Selection.Clear',
      onClick: this.onClearSelectionClick,
      verify: () => this.isSelected,
      withSelection: true
    }, {
      icon: 'delete',
      className: 'danger',
      text: 'Delete',
      onClick: this.onDeleteClick,
      verify: () => !this.searchSuper.selection.isSelecting &&
        this.managers.appMessagesManager.canDeleteMessage(this.message)
    }, {
      icon: 'delete',
      className: 'danger',
      text: 'Message.Context.Selection.Delete',
      onClick: this.onDeleteClick,
      verify: () => this.searchSuper.selection.isSelecting &&
        this.searchSuper.selection.selectionDeleteBtn &&
        !this.searchSuper.selection.selectionDeleteBtn.classList.contains('hide'),
      withSelection: true
    }];
    this.element = ButtonMenuSync({buttons: this.buttons, listenerSetter: this.listenerSetter});
    this.element.classList.add('search-contextmenu', 'contextmenu');
    getOverlayRoot().append(this.element);
  }
}
