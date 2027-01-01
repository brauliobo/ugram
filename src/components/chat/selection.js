import {mountVueRegion, VueRegionMode} from '@/vue';
import ChatSelectionBar from '@/vue/chat/ChatSelectionBar.vue';
import SetTransition from '@components/singleTransition';
import findUpClassName from '@helpers/dom/findUpClassName';
import {expandAlbumSelectionRange, isSameGroupedSelectionUnit, setAlbumItemsSelection} from '@components/chat/selectionRange';
import {ChatType} from '@components/chat/chatType';
import {getMessageSelectionGroup} from '@components/chat/isSameMessageSelectionGroup';
import {canSelectMessageBubble} from '@components/chat/selectionPolicy';
import AppSelection from '@components/chat/selection/appSelection';
import SearchSelection from '@components/chat/selection/searchSelection';
import {canAndroidSystemShare, shareMessagesWithAndroidSystem} from '@/ugram/androidShare';
import {
  buildForwardPeerMids,
  showDeleteMessagesPopup,
  showForwardMessagesPopup,
  showReportMessagesPopup,
  showSendNowPopup
} from '@components/chat/selection/shared';
import backend from '@backend';

export {AppSelection, SearchSelection};

export function isDownloadableSelectionMessage(message, noForwards = false) {
  if(!message) {
    return false;
  }
  if(!backend.model.message.canSaveMedia(message, noForwards)) {
    return false;
  }
  return Boolean(message.media?.photo || message.media?.document);
}

export default class ChatSelection extends AppSelection {
  get isReportSelection() {
    return !!this.reportSelectionData;
  }

  constructor(chat, bubbles, input) {
    super({
      getElementFromTarget: (target) => findUpClassName(target, 'grouped-item') || findUpClassName(target, 'bubble'),
      verifyTarget: (e, target) => {
        // LEFT BUTTON
        // проверка внизу нужна для того, чтобы не активировать селект если target потомок .bubble
        const bad = !this.selectedMids.size &&
          !this.isTextSelectionTarget(e.target, target) &&
          !e.target.classList.contains('bubble') &&
          !e.target.classList.contains('document-selection') &&
          target;
        return !bad;
      },
      verifyMouseMoveTarget: (e, element, selecting) => {
        const bad = e.target !== element &&
          !e.target.classList.contains('document-selection') &&
          selecting === undefined &&
          !this.selectedMids.size &&
          !this.nativeTextSelection;
        return !bad;
      },
      verifyTouchLongPress: () => !this.chat.input.recording,
      targetLookupClassName: 'bubble',
      lookupBetweenParentClassName: 'bubbles-inner',
      lookupBetweenElementsQuery: '.bubble:not(.is-multiple-documents), .grouped-item',
      onTouchLongPress: () => {
        const {replySwipeHandler} = this.chat.bubbles;
        replySwipeHandler?.reset();
      }
    });
    this.chat = chat;
    this.bubbles = bubbles;
    this.input = input;
    this.selectionActionSeq = 0;
    this.toggleByElement = (bubble, selected) => {
      if(!this.canSelectBubble(bubble)) {
        return;
      }
      const mid = +bubble.dataset.mid;
      const peerId = bubble.dataset.peerId.toPeerId();
      const isGrouped = bubble.classList.contains('is-grouped');
      if(isGrouped) {
        if(selected !== undefined && setAlbumItemsSelection({
          album: bubble,
          selected,
          getGroupedItems: (album) => this.bubbles.getBubbleGroupedItems(album),
          setElementSelection: (element, selected) => this.toggleByElement(element, selected)
        })) {
          return;
        }
        if(!this.isGroupedBubbleSelected(bubble)) {
          const set = this.selectedMids.get(peerId);
          if(set) {
            const mids = this.getMidsFromGroupContainer(bubble);
            mids.forEach(({mid}) => set.delete(mid));
          }
        }
        this.bubbles.getBubbleGroupedItems(bubble).map((item) => this.toggleByElement(item));
        return;
      }
      const isSelected = this.isMidSelected(peerId, mid);
      if(selected !== undefined && selected === isSelected) {
        return;
      }
      if(!this.toggleMid(peerId, mid)) {
        return;
      }
      this.refreshSelectionGroup();
      const isGroupedItem = bubble.classList.contains('grouped-item');
      if(isGroupedItem) {
        const groupContainer = findUpClassName(bubble, 'bubble');
        const isGroupedSelected = this.isGroupedBubbleSelected(groupContainer);
        const isGroupedMidsSelected = this.isGroupedMidsSelected(groupContainer);
        const willChange = isGroupedMidsSelected || isGroupedSelected;
        if(willChange) {
          this.updateElementSelection(groupContainer, isGroupedMidsSelected);
        }
      }
      this.updateElementSelection(bubble, this.isMidSelected(peerId, mid));
    };
    this.onToggleSelection = async(forwards, animate) => {
      // Every plate is the same width now, so this just cross-fades.
      await this.chat.input.center(animate);
      SetTransition({
        element: this.input.chatInput,
        className: 'is-selecting',
        forwards,
        duration: animate ? 200 : 0
      });
      SetTransition({
        element: this.listenElement,
        className: 'is-selecting',
        forwards,
        duration: animate ? 200 : 0,
        onTransitionEnd: () => {
          if(!this.isSelecting) {
            this.removeSelectionContainer();
            this.selectedText = undefined;
          }
        }
      });
      // * the plate layout depends on the mode — rebuild it if the mode has changed
      if(this.isSelecting &&
        this.selectionContainer &&
        this.selectionContainerForReport !== !!this.isReportSelection) {
        this.removeSelectionContainer();
      }
      if(this.isSelecting && !this.selectionContainer) {
        this.selectionContainerForReport = !!this.isReportSelection;
        this.selectionInputWrapper = document.createElement('div');
        this.selectionInputWrapper.classList.add('chat-input-wrapper', 'selection-wrapper');
        this.selectionInputWrapper.dataset.vueMountOwner = 'chat-selection-bar';
        const subscribers = new Set();
        let snapshot = {
          isReport: this.selectionContainerForReport,
          isScheduled: this.chat.type === ChatType.Scheduled,
          length: this.length(),
          cantForward: true,
          cantDelete: true,
          cantSend: true,
          cantCopy: true,
          downloadableCount: 0,
          canNativeShare: canAndroidSystemShare()
        };
        this.selectionBarController = {
          getSnapshot: () => snapshot,
          subscribe(subscriber) {
            subscribers.add(subscriber);
            return () => subscribers.delete(subscriber);
          },
          update(patch) {
            snapshot = {...snapshot, ...patch};
            subscribers.forEach((subscriber) => subscriber(snapshot));
          },
          dispose() {
            subscribers.clear();
          }
        };
        this.selectionBarMountHandle = mountVueRegion({
          component: ChatSelectionBar,
          target: this.selectionInputWrapper,
          mode: VueRegionMode.PURE_VAPOR,
          props: {
            controller: this.selectionBarController,
            onCancel: () => this.cancelSelection(),
            onDelete: () => {
              showDeleteMessagesPopup(this.chat.peerId, this.getSelectedMids(), this.chat.type, () => {
                this.cancelSelection();
              });
            },
            onForward: () => {
              showForwardMessagesPopup(buildForwardPeerMids(this.selectedMids), () => {
                this.cancelSelection();
              });
            },
            onSendNow: () => {
              showSendNowPopup(this.chat.peerId, [...this.selectedMids.get(this.chat.peerId)], () => {
                this.cancelSelection();
              });
            },
            onReport: () => {
              const mids = this.getSelectedMids();
              const data = this.reportSelectionData;
              if(!mids.length || !data) {
                return;
              }
              showReportMessagesPopup(this.chat.peerId, mids, data.option, data.text, () => {
                this.cancelSelection();
              });
            },
            onCopy: () => {
              void this.copySelected();
            },
            onDownload: () => {
              void this.downloadSelectedMedia();
            },
            onNativeShare: () => {
              void this.shareSelectedNative();
            }
          }
        });
        this.selectionContainer = this.selectionInputWrapper.querySelector('.selection-container');
        this.selectionCountEl = this.selectionInputWrapper.querySelector('.selection-container-count');
        this.selectionDeleteBtn = this.selectionInputWrapper.querySelector('.selection-container-delete');
        this.selectionForwardBtn = this.selectionInputWrapper.querySelector('.selection-container-forward');
        this.selectionSendNowBtn = this.selectionInputWrapper.querySelector('.selection-container-send');
        this.selectionReportBtn = this.selectionInputWrapper.querySelector('.selection-container-report');
        this.selectionCopyBtn = this.selectionInputWrapper.querySelector('.selection-container-copy');
        this.selectionDownloadBtn = this.selectionInputWrapper.querySelector('.selection-container-download');
        this.selectionInputWrapper.style.opacity = '0';
        this.input.inputContainer.append(this.selectionInputWrapper);
        void this.selectionInputWrapper.offsetLeft; // reflow
        this.selectionInputWrapper.style.opacity = '';
      }
    };
    this.onUpdateContainer = (cantForward, cantDelete, cantSend, extra) => {
      if(!this.selectionBarController) {
        return;
      }
      this.selectionBarController.update({
        length: this.length(),
        cantForward,
        cantDelete,
        cantSend,
        ...(extra || {})
      });
    };
    this.onCancelSelection = async() => {
      this.reportSelectionData = undefined;
    };
  }

  isSameSelectionUnit(anchor, element) {
    return isSameGroupedSelectionUnit(anchor, element);
  }

  getElementsBetween(first, last) {
    const elements = super.getElementsBetween(first, last);
    if(first === last) {
      // * there is no range yet — expanding the endpoints here would pull in the whole album
      return elements;
    }
    return expandAlbumSelectionRange({
      first,
      last,
      elements,
      getGroupedItems: (bubble) => this.bubbles.getBubbleGroupedItems(bubble)
    });
  }

  appendCheckbox(bubble, checkboxField) {
    checkboxField.label.classList.add('bubble-select-checkbox');
    if(bubble.classList.contains('document-container')) {
      bubble.querySelector('.document, audio-element').append(checkboxField.label);
    } else {
      super.appendCheckbox(bubble, checkboxField);
    }
  }

  enterReportSelection(data) {
    if(this.isSelecting) {
      // * an unrelated active selection must not become the report payload — start fresh
      this.cancelSelection(true);
    }
    this.reportSelectionData = data;
    if(!this.toggleSelection(true, true)) {
      // * the previous plate can survive the synchronous cancel — rebuild it for the report mode
      Promise.resolve(this.onToggleSelection(true, !this.doNotAnimate))
        .then(() => this.updateContainer(true));
    }
  }

  cleanup() {
    this.reportSelectionData = undefined;
    super.cleanup();
  }

  async getSafeSelectedMessages() {
    const messages = await this.getSelectedMessages();
    return messages.filter(Boolean);
  }

  isSelectionNoForwards(messages) {
    const allEphemeral = messages.length > 0 && messages.every((message) => Boolean(message?.isEphemeral));
    return allEphemeral ? false : Boolean(this.chat?.noForwards);
  }

  async updateSelectionActionState() {
    if(!this.selectionBarController) {
      return;
    }
    const seq = ++this.selectionActionSeq;
    const messages = await this.getSafeSelectedMessages();
    if(seq !== this.selectionActionSeq || !this.selectionBarController) {
      return;
    }
    const noForwards = this.isSelectionNoForwards(messages);
    const hasCopyableText = !noForwards && messages.some((message) => Boolean(backend.model.message.text(message)) && !backend.model.message.isNoForwards(message));
    const downloadableCount = messages.reduce((count, message) => (
      count + (isDownloadableSelectionMessage(message, noForwards) ? 1 : 0)
    ), 0);
    this.selectionBarController.update({
      cantCopy: !hasCopyableText,
      downloadableCount
    });
    this.selectionDownloadBtn = this.selectionInputWrapper?.querySelector('.selection-container-download') || null;
  }

  async copySelected() {
    const rawMessages = await this.getSafeSelectedMessages();
    const noForwards = this.isSelectionNoForwards(rawMessages);
    if(noForwards) {
      return false;
    }
    const messages = rawMessages
      .filter((message) => Boolean(backend.model.message.text(message)) && !backend.model.message.isNoForwards(message))
      .sort((a, b) => (backend.model.message.date(a) || 0) - (backend.model.message.date(b) || 0) || (backend.model.message.id(a) || 0) - (backend.model.message.id(b) || 0));
    if(!messages.length) {
      return false;
    }
    const [
      {copyTextToClipboard},
      {default: prepareTextWithEntitiesForCopying},
      {default: getPeerTitle},
      {getFullDate},
      {toastNew}
    ] = await Promise.all([
      import('@helpers/clipboard'),
      import('@helpers/prepareTextWithEntitiesForCopying'),
      import('@components/wrappers/getPeerTitle'),
      import('@helpers/date/getFullDate'),
      import('@components/toast')
    ]);
    const meta = messages.length > 1 ? await Promise.all(messages.map(async(message) => {
      const peerTitle = backend.model.message.senderPeerId(message) ? await getPeerTitle({
        peerId: backend.model.message.senderPeerId(message),
        plainText: true
      }).catch(() => '') : '';
      const date = backend.model.message.date(message) ? getFullDate(new Date(backend.model.message.date(message) * 1000), {
        noSeconds: true,
        monthAsNumber: true,
        timeJoiner: ' ',
        leadingZero: true
      }) : '';
      if(peerTitle && date) {
        return `${peerTitle}, [${date}]`;
      }
      return peerTitle || (date ? `[${date}]` : '');
    })) : [];
    const {text, html} = prepareTextWithEntitiesForCopying(messages.map((message) => ({
      text: backend.model.message.text(message),
      entities: message.totalEntities || message.entities
    })), meta);
    await copyTextToClipboard(text, html);
    toastNew({langPackKey: 'TextCopied'});
    this.cancelSelection();
    return true;
  }

  async downloadSelectedMedia() {
    const rawMessages = await this.getSafeSelectedMessages();
    const noForwards = this.isSelectionNoForwards(rawMessages);
    const downloadable = rawMessages
      .filter((message) => isDownloadableSelectionMessage(message, noForwards))
      .sort((a, b) => (backend.model.message.date(a) || 0) - (backend.model.message.date(b) || 0) || (backend.model.message.id(a) || 0) - (backend.model.message.id(b) || 0));
    if(!downloadable.length) {
      return 0;
    }
    const {default: appDownloadManager} = await import('@lib/appDownloadManager');
    const queueId = this.bubbles?.lazyLoadQueue?.queueId;
    let started = 0;
    for(const message of downloadable) {
      const media = backend.model.message.media(message, true);
      if(!media) {
        continue;
      }
      appDownloadManager.downloadToDisc({
        media,
        ...(queueId !== undefined ? {queueId} : {})
      });
      started += 1;
    }
    if(started > 0) {
      this.cancelSelection();
    }
    return started;
  }

  async shareSelectedNative() {
    if(!canAndroidSystemShare()) {
      return false;
    }
    const rawMessages = await this.getSafeSelectedMessages();
    if(!rawMessages.length || this.isSelectionNoForwards(rawMessages)) {
      return false;
    }
    const sorted = rawMessages
      .slice()
      .sort((a, b) => (backend.model.message.date(a) || 0) - (backend.model.message.date(b) || 0) || (backend.model.message.id(a) || 0) - (backend.model.message.id(b) || 0));
    const ok = await shareMessagesWithAndroidSystem(sorted, {
      queueId: this.bubbles?.lazyLoadQueue?.queueId
    });
    if(ok) {
      this.cancelSelection();
    }
    return ok;
  }

  async updateContainer(forceSelection = false) {
    if(this.isReportSelection) {
      // * no forward/delete state to compute — only the count matters here
      this.onUpdateContainer(true, true, true, {cantCopy: true, downloadableCount: 0});
      return;
    }
    const ret = await super.updateContainer(forceSelection);
    await this.updateSelectionActionState();
    return ret;
  }

  toggleSelection(toggleCheckboxes = true, forceSelection = false) {
    // * while choosing messages to report, the selection survives reaching zero
    // * selected — the mode ends only via cancel or a sent report
    const ret = super.toggleSelection(toggleCheckboxes, forceSelection || this.isReportSelection);
    if(ret && !this.isSelecting) {
      this.reportSelectionData = undefined;
      this.refreshSelectionGroup();
    }
    if(ret && toggleCheckboxes) {
      const history = this.bubbles.getRenderedHistory('asc');
      for(const fullMid of history) {
        if(this.bubbles.skippedMids.has(fullMid)) {
          continue;
        }
        const bubble = this.bubbles.getBubble(fullMid);
        this.toggleElementCheckbox(bubble, this.isSelecting);
      }
    }
    return ret;
  }

  toggleElementCheckbox(bubble, show) {
    if(show && !this.canSelectBubble(bubble)) {
      return;
    }
    const ret = super.toggleElementCheckbox(bubble, show);
    if(ret) {
      const isGrouped = bubble.classList.contains('is-grouped');
      if(isGrouped) {
        this.bubbles.getBubbleGroupedItems(bubble).forEach((item) => this.toggleElementCheckbox(item, show));
      }
    }
    return ret;
  }

  isElementShouldBeSelected(element) {
    const isGrouped = element.classList.contains('is-grouped');
    return super.isElementShouldBeSelected(element) && (!isGrouped || this.isGroupedMidsSelected(element));
  }

  isGroupedBubbleSelected(bubble) {
    const groupedCheckboxInput = this.getCheckboxInputFromElement(bubble);
    return groupedCheckboxInput?.checked;
  }

  getMidsFromGroupContainer(groupContainer) {
    const elements = this.chat.bubbles.getBubbleGroupedItems(groupContainer);
    if(!elements.length) {
      elements.push(groupContainer);
    }
    return elements.map((element) => {
      return {
        mid: +element.dataset.mid,
        peerId: element.dataset.peerId.toPeerId()
      };
    });
  }

  isGroupedMidsSelected(groupContainer) {
    const mids = this.getMidsFromGroupContainer(groupContainer);
    const selectedMids = mids.filter(({peerId, mid}) => this.isMidSelected(peerId, mid));
    return mids.length === selectedMids.length;
  }

  getCheckboxInputFromElement(bubble) {
    return bubble.classList.contains('document-container') ?
      bubble.querySelector('label input') :
      super.getCheckboxInputFromElement(bubble);
  }

  canSelectBubble(bubble) {
    return canSelectMessageBubble(bubble, this.selectedMids);
  }

  refreshSelectionGroup() {
    const isEphemeral = getMessageSelectionGroup(this.selectedMids);
    const groups = new Map();
    const history = this.bubbles.getRenderedHistory('asc');
    for(const fullMid of history) {
      if(this.bubbles.skippedMids.has(fullMid)) {
        continue;
      }
      const bubble = this.bubbles.getBubble(fullMid);
      if(!bubble) {
        continue;
      }
      const isCompatible = isEphemeral === undefined ||
        isEphemeral === bubble.classList.contains('is-ephemeral');
      bubble.classList.toggle('selection-group-incompatible', !isCompatible);
      if(this.isSelecting) {
        this.toggleElementCheckbox(bubble, isCompatible);
      }
      const group = findUpClassName(bubble, 'bubbles-group');
      if(group) {
        groups.set(group, !!groups.get(group) || isCompatible);
      }
    }
    for(const [group, hasCompatibleBubble] of groups) {
      group.classList.toggle('selection-group-incompatible', !hasCompatibleBubble);
    }
  }

  removeSelectionContainer() {
    this.selectionBarMountHandle?.unmount();
    this.selectionBarController?.dispose();
    this.selectionBarMountHandle =
      this.selectionBarController =
        null;
    this.selectionInputWrapper?.remove();
    this.selectionActionSeq += 1;
    this.selectionInputWrapper =
      this.selectionContainer =
        this.selectionCountEl =
          this.selectionSendNowBtn =
            this.selectionForwardBtn =
              this.selectionDeleteBtn =
                this.selectionReportBtn =
                  this.selectionCopyBtn =
                    this.selectionDownloadBtn =
                      null;
    this.selectionContainerForReport = undefined;
  }
}
