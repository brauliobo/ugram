import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import ButtonIcon from '@components/buttonIcon';
import SetTransition from '@components/singleTransition';
import ListenerSetter from '@helpers/listenerSetter';
import {i18n} from '@lib/langPack';
import findUpClassName from '@helpers/dom/findUpClassName';
import replaceContent from '@helpers/dom/replaceContent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {ChatType} from '@components/chat/chatType';
import {appImManager} from '@lib/appImManagerInstance';
import AppSelection from '@components/chat/selection/appSelection';
import {buildForwardPeerMids, showDeleteMessagesPopup, showForwardMessagesPopup} from '@components/chat/selection/shared';

export default class SearchSelection extends AppSelection {
  constructor(searchSuper, managers, listenerSetter) {
    super({
      managers,
      verifyTarget: (e, target) => !!target && this.isSelecting,
      getElementFromTarget: (target) => findUpClassName(target, 'search-super-item'),
      targetLookupClassName: 'search-super-item',
      lookupBetweenParentClassName: 'tabs-tab',
      lookupBetweenElementsQuery: '.search-super-item'
    });
    this.searchSuper = searchSuper;
    this.toggleByElement = (element, selected) => {
      const mid = +element.dataset.mid;
      const peerId = element.dataset.peerId.toPeerId();
      const isSelected = this.isMidSelected(peerId, mid);
      if(selected !== undefined && selected === isSelected) {
        return;
      }
      if(!this.toggleMid(peerId, mid)) {
        return;
      }
      this.updateElementSelection(element, this.isMidSelected(peerId, mid));
    };
    this.onUpdateContainer = (cantForward, cantDelete) => {
      const length = this.length();
      replaceContent(this.selectionCountEl, i18n('messages', [length]));
      this.selectionGotoBtn.classList.toggle('hide', length !== 1);
      this.selectionForwardBtn.classList.toggle('hide', cantForward);
      this.selectionDeleteBtn && this.selectionDeleteBtn.classList.toggle('hide', cantDelete);
    };
    this.onToggleSelection = (forwards, animate) => {
      SetTransition({
        element: this.searchSuper.navScrollableContainer,
        className: 'is-selecting',
        forwards,
        duration: animate ? 200 : 0,
        onTransitionEnd: () => {
          if(!this.isSelecting) {
            this.containerListenerSetter?.removeAll();
            this.containerListenerSetter = null;
            this.selectionContainer.remove();
            this.selectionContainer =
              this.selectionForwardBtn =
                this.selectionDeleteBtn =
                  null;
            this.selectedText = undefined;
          }
        }
      });
      SetTransition({
        element: this.searchSuper.container,
        className: 'is-selecting',
        forwards,
        duration: 200
      });
      if(this.isSelecting) {
        if(!this.selectionContainer) {
          const BASE_CLASS = 'search-super-selection';
          this.selectionContainer = document.createElement('div');
          this.selectionContainer.classList.add(BASE_CLASS + '-container');
          this.containerListenerSetter = new ListenerSetter();
          const btnCancel = ButtonIcon(`close ${BASE_CLASS}-cancel`, {noRipple: true});
          attachClickEvent(btnCancel, () => this.cancelSelection(), {listenerSetter: this.containerListenerSetter, once: true});
          this.selectionCountEl = document.createElement('div');
          this.selectionCountEl.classList.add(BASE_CLASS + '-count');
          const attachClickOptions = {listenerSetter: this.containerListenerSetter};
          this.selectionGotoBtn = ButtonIcon(`message ${BASE_CLASS}-goto`);
          attachClickEvent(this.selectionGotoBtn, () => {
            const peerId = [...this.selectedMids.keys()][0];
            const mid = [...this.selectedMids.get(peerId)][0];
            this.cancelSelection();
            void appImManager.setInnerPeer({
              peerId,
              lastMsgId: mid,
              threadId: this.searchSuper.mediaTab.type === 'saved' ? this.searchSuper.searchContext.peerId : this.searchSuper.searchContext.threadId
            });
          }, attachClickOptions);
          this.selectionForwardBtn = ButtonIcon(`forward ${BASE_CLASS}-forward`);
          attachClickEvent(this.selectionForwardBtn, () => {
            showForwardMessagesPopup(buildForwardPeerMids(this.selectedMids), () => {
              this.cancelSelection();
            });
          }, attachClickOptions);
          if(this.isPrivate) {
            this.selectionDeleteBtn = ButtonIcon(`delete danger ${BASE_CLASS}-delete`);
            attachClickEvent(this.selectionDeleteBtn, () => {
              const peerId = this.searchSuper.searchContext.peerId;
              showDeleteMessagesPopup(peerId, this.getSelectedMids(), ChatType.Chat, () => {
                this.cancelSelection();
              });
            }, attachClickOptions);
          }
          this.selectionContainer.append(...[
            btnCancel,
            this.selectionCountEl,
            this.selectionGotoBtn,
            this.selectionForwardBtn,
            this.selectionDeleteBtn
          ].filter(Boolean));
          const transitionElement = this.selectionContainer;
          transitionElement.style.opacity = '0';
          this.searchSuper.navScrollableContainer.append(transitionElement);
          void transitionElement.offsetLeft; // reflow
          transitionElement.style.opacity = '';
        }
      }
    };
    this.isPrivate = !searchSuper.showSender;
    !IS_TOUCH_SUPPORTED && this.attachListeners(searchSuper.container, listenerSetter);
  }

  toggleSelection(toggleCheckboxes = true, forceSelection = false) {
    const ret = super.toggleSelection(toggleCheckboxes, forceSelection);
    if(ret && toggleCheckboxes) {
      const elements = Array.from(this.searchSuper.tabsContainer.querySelectorAll('.search-super-item'));
      elements.forEach((element) => {
        this.toggleElementCheckbox(element, this.isSelecting);
      });
    }
    return ret;
  }
}
