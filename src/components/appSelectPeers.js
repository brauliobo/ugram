import appDialogsManager from '@lib/appDialogsManager';
import Scrollable from '@components/scrollable';
import {FocusDirection} from '@helpers/fastSmoothScroll';
import CheckboxField from '@components/checkboxField';
import findUpAttribute from '@helpers/dom/findUpAttribute';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent, simulateClickEvent} from '@helpers/dom/clickEvent';
import safeAssign from '@helpers/object/safeAssign';
import filterAsync from '@helpers/array/filterAsync';
import SettingSection from '@components/settingSection';
import DialogsPlaceholder from '@helpers/dialogsPlaceholder';
import ListenerSetter from '@helpers/listenerSetter';
import {hideToast, toastNew} from '@components/toast';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import anchorCallback from '@helpers/dom/anchorCallback';
import SelectorSearch from '@components/selectorSearch';
import PopupPremium from '@components/popups/premium';
import SearchIndex from '@lib/searchIndex';
import createContextMenu from '@helpers/dom/createContextMenu';
import {
  canLoadContacts,
  filterPeerByRights,
  getMoreChannelParticipants,
  getMoreContacts,
  getMoreCustomPeers,
  getMoreDialogs
} from '@components/appSelectPeers/loaders';
import {
  decorateContactRequirements,
  processEmptySearchPlaceholder,
  renderSelectPeersGridResults,
  renderSelectPeersResults,
  wrapSelectPeerSubtitle
} from '@components/appSelectPeers/renderers';
import backend, {BACKEND_EVENTS} from '@backend';
import {FOLDER_ID_ALL} from '@backend/constants';

const PEER_TYPE_MATCHERS = Object.freeze({
  isAnyGroup: async(peerId) => backend.model.peer.isAnyGroup(await backend.peers.get(peerId)),
  isBot: async(peerId) => backend.model.peer.isBot(await backend.peers.get(peerId)),
  isBotforum: async(peerId) => backend.model.peer.isBotForumView(await backend.peers.get(peerId)),
  isBroadcast: async(peerId) => backend.model.peer.isBroadcastChannel(await backend.peers.get(peerId)),
  isBroadcastGroup: async(peerId) => backend.model.peer.isBroadcastGroup(await backend.peers.get(peerId)),
  isChannel: async(peerId) => backend.model.peer.isChannel(await backend.peers.get(peerId)),
  isContact: async(peerId) => backend.model.peer.isContact(await backend.peers.get(peerId)),
  isForum: async(peerId) => backend.model.peer.isForum(await backend.peers.get(peerId)),
  isMegagroup: async(peerId) => backend.model.peer.isMegagroup(await backend.peers.get(peerId)),
  isMonoforum: async(peerId) => backend.model.peer.isMonoforum(await backend.peers.get(peerId)),
  isRegularUser: async(peerId) => backend.model.peer.isRegularUser(await backend.peers.get(peerId)),
  isSavedDialog: (peerId, threadId) => peerId === backend.session.peekMyId() && !!threadId,
  isUser: (peerId) => peerId.isUser(),
  isAnyChat: (peerId) => peerId.isAnyChat()
});

class AppSelectPeers {
  constructor(options) {
    this.container = document.createElement('div');
    this.list = appDialogsManager.createChatList();
    this.selected = new Set();
    this.changes = [];
    this.freezed = false;
    this.folderId = 0;
    this.offsetIndex = 0;
    this.query = '';
    this.loadedWhat = {};
    this.renderedPeerIds = new Set();
    this.peerType = ['dialogs'];
    this.multiSelect = 'enabled';
    this.rippleEnabled = true;
    this.avatarSize = 'abitbigger';
    this.tempIds = {};
    this.selfPresence = 'Presence.YourChat';
    this.needSwitchList = false;
    this.design = 'round';
    this.participants = new Map();
    this.starsAmountByPeer = new Map();
    this.prependedPeerIds = false;

    this.onInput = () => {
      const value = this.inputSearch.value;
      if(this.query === value) {
        return;
      }
      if(this.peerType.includes('contacts') || this.peerType.includes('dialogs')) {
        this.cachedContacts = undefined;
      }
      if(this.peerType.includes('dialogs')) {
        this._setFolderId(value);
        this.offsetIndex = 0;
      }
      for(const i in this.tempIds) {
        ++this.tempIds[i];
      }
      this.oldList ??= this.list;
      this.list = appDialogsManager.createChatList();
      this.promise = undefined;
      this.query = value;
      this.onSearchChange?.(value);
      this.renderedPeerIds.clear();
      this.prependedPeerIds = false;
      this.needSwitchList = true;
      this.middlewareHelperLoader.clean();
      this.loadedWhat = {};
      if(this.peerType.includes('dialogs')) {
        this.loadedWhat.dialogs = false;
        this.loadedWhat.archived = false;
        this.loadedWhat.contacts = false;
      }
      if(this.peerType.includes('contacts')) {
        this.loadedWhat.contacts = false;
      }
      if(this.peerType.includes('channelParticipants')) {
        this.loadedWhat.channelParticipants = false;
      }
      if(this.peerType.includes('custom')) {
        this.loadedWhat.custom = false;
      }
      if(this.oldList?.childElementCount) {
        this.emptySearchPlaceholderHideSetter?.(true);
      }
      this.getMoreResults();
    };

    this.checkForTriggers = () => {
      this.scrollable.checkForTriggers();
    };

    this.processPlaceholderOnResults = () => {
      processEmptySearchPlaceholder(this);
    };

    safeAssign(this, options);
    if(typeof options.multiSelect === 'boolean') {
      this.multiSelect = options.multiSelect ? 'enabled' : 'disabled';
    }
    this.listenerSetter ??= new ListenerSetter();
    this.checkboxSide ??= 'right';
    this.exceptSelf ??= false;
    this.meAsSaved ??= !(this.peerType.length === 1 && this.peerType[0] === 'channelParticipants');
    this.headerSearch = !this.noSearch;
    this.excludePeerIds ??= new Set();
    this.showSelectedChips ??= true;
    if(this.exceptSelf) {
      this.excludePeerIds.add(backend.session.peekMyId());
    }
    this.children = [];
    this.middlewareHelper = options.middleware.create();
    this.middlewareHelperLoader = this.middlewareHelper.get().create();
    if(!this.noPlaceholder) {
      this.dialogsPlaceholder = new DialogsPlaceholder(options.placeholderSizes || {
        avatarSize: 42,
        avatarMarginRight: 18,
        marginVertical: 7,
        marginLeft: 12 + (this.design === 'square' ? 48 : 0),
        totalHeight: 56,
        gapVertical: options.placeholderElementsGap,
        statusWidth: 0,
        night: this.night
      });
    }
    this.container.classList.add('selector', 'selector-' + this.design, 'selector-' + this.checkboxSide);
    this.setMultiSelectMode(this.multiSelect);
    this.multiSelectWasHidden = this.multiSelect === 'hidden';

    const f = (this.renderResultsFunc || (this.recipientGrid ? this.renderGridResults : this.renderResults)).bind(this);
    this.renderResultsFunc = async(peerIds, append) => {
      const middleware = this.middlewareHelperLoader.get();
      if(this.needSwitchList) {
        this.needSwitchList = false;
      }
      peerIds = peerIds.filter((peerId) => {
        if(this.excludePeerIds.has(peerId)) {
          return false;
        }
        if(options.excludeMonoforums) {
          const chat = backend.chats.peekChat(peerId.toChatId());
          if(backend.model.peer.isMonoforum(chat)) {
            return false;
          }
        }
        if(options.excludeBotforums && backend.model.peer.isBotForumView(backend.peers.peek(peerId))) {
          return false;
        }
        const notRendered = !this.renderedPeerIds.has(peerId);
        if(notRendered) {
          this.renderedPeerIds.add(peerId);
        }
        return notRendered;
      });
      if(this.filterPeerTypeBy) {
        const isFunction = typeof this.filterPeerTypeBy === 'function';
        peerIds = await filterAsync(peerIds, async(peerId) => {
          if(peerId.isPeerId()) {
            if(isFunction) {
              const peer = await backend.peers.get(peerId);
              return this.filterPeerTypeBy(peer);
            }
            for(const method of this.filterPeerTypeBy) {
              const matcher = PEER_TYPE_MATCHERS[method];
              if(!matcher) {
                throw new Error(`Unknown filterPeerTypeBy method: ${method}`);
              }
              if(await matcher(peerId)) {
                return true;
              }
            }
            return false;
          }
          return true;
        });
        if(!middleware()) {
          return;
        }
      }
      await f(peerIds, append);
      if(!middleware()) {
        return;
      }
      if(this.oldList && !this.promise) {
        this.oldList.replaceWith(this.list);
        this.oldList = undefined;
      }
      if(!this.promise) {
        this.processPlaceholderOnResults();
      }
      decorateContactRequirements(this, peerIds);
    };

    this.heightContainer = document.createElement('div');
    this.heightContainer.classList.add('selector-height-container');
    const section = this.section = new SettingSection({
      name: this.sectionNameLangPackKey,
      caption: this.sectionCaption
    });
    section.container.classList.add('is-visible');
    if(this.sectionNameLangPackKey) {
      section.content = section.generateContentElement();
    }
    if(!this.sectionCaption) {
      section.content.classList.add('selector-list-section-content');
      section.container.classList.add('selector-list-section-container');
    }
    section.content.append(this.list);
    this.heightContainer.append(section.container);
    const hadScrollable = !!this.scrollable;
    this.scrollable || (this.scrollable = new Scrollable());
    this.scrollable.container.classList.add('selector-scrollable');
    this.container.append(this.scrollable.container);
    this.children.push(this.heightContainer);

    if(!this.noSearch) {
      this.selectorSearch = new SelectorSearch({
        middlewareHelper: this.middlewareHelper,
        multiSelect: this.multiSelect !== 'disabled',
        onInput: () => this.onInput(),
        onChipClick: (key) => {
          if(this.freezed) {
            return;
          }
          const li = this.getElementByKey(key);
          if(!li) {
            this.remove(key);
          } else {
            simulateClickEvent(li);
          }
        }
      });
      this.searchSection = this.selectorSearch.section;
      this.inputSearch = this.selectorSearch.inputSearch;
      this.input = this.selectorSearch.input;
      this.children.unshift(this.selectorSearch.gradient, this.selectorSearch.section.container);
    } else {
      this.scrollable.attachBorderListeners();
    }

    const findPeerTarget = (node) => (node instanceof Element ? node : node?.parentElement)
      ?.closest('.row[data-peer-id], .btn-primary[data-peer-id]');

    attachClickEvent(this.container, async(e) => {
      const target = findPeerTarget(e.target);
      if(!target) {
        return;
      }
      cancelEvent(e);
      if(this.freezed) {
        return;
      }
      let key = target.dataset.peerId;
      key = key.isPeerId() ? key.toPeerId() : key;
      if(key.isPeerId() && target.classList.contains('is-premium-locked')) {
        wrapPeerTitle({peerId: key, onlyFirstName: true}).then((title) => {
          toastNew({
            langPackKey: 'OnlyPremiumCanMessage',
            langPackArguments: [
              title,
              anchorCallback(() => {
                hideToast();
                PopupPremium.show();
              })
            ]
          });
        });
        return;
      }
      const adding = !this.selected.has(key);
      if(this.onSelect) {
        const result = await this.onSelect(key, adding, e);
        if(result === false) {
          return;
        }
      }
      const result = adding ? this.add({key}) : this.remove(key);
      if(!result) {
        return;
      }
      this.toggleElementCheckboxByKey(key, adding);
    });

    if(this.multiSelect === 'hidden') {
      let target;
      let key;
      const contextMenuButtons = [{
        icon: 'select',
        text: 'SelectChat',
        onClick: () => {
          this.setMultiSelectMode('enabled');
          simulateClickEvent(target);
        },
        verify: () => !this.selected.has(key)
      }, {
        icon: 'close',
        text: 'Deselect',
        onClick: () => {
          simulateClickEvent(target);
        },
        verify: () => this.selected.has(key)
      }];
      createContextMenu({
        listenTo: this.container,
        buttons: contextMenuButtons,
        findElement: (e) => findPeerTarget(e.target),
        onOpen: (_e, _target) => {
          target = _target;
          key = target.dataset.peerId;
          key = key.isPeerId() ? key.toPeerId() : key;
        },
        listenerSetter: this.listenerSetter,
        middleware: this.middlewareHelper.get()
      });
    }

    this.scrollable.onScrolledBottom = () => {
      this.getMoreResults();
    };
    this.appendTo.append(this.container);

    const onChatParticipant = (participant, peerId, needAdd = this.channelParticipantsUpdateFilter(participant)) => {
      if(needAdd) {
        this.participants.set(peerId, participant);
        this.renderResultsFunc([peerId], false);
      } else {
        this.participants.delete(peerId);
        this.deletePeerId(peerId);
      }
    };

    if(this.channelParticipantsUpdateFilter) {
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.CHAT_PARTICIPANT, (update) => {
        const details = backend.model.participant.updateDetails(update);
        if(details.chatPeerId !== (this.channelParticipantsUpdatePeerId ?? this.peerId)) {
          return;
        }
        onChatParticipant(details.next, details.userPeerId);
      }));
    }

    if(this.channelParticipantsUpdateFilter && backend.model.peer.isChat(backend.peers.peek(this.peerId))) {
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.CHAT_FULL_UPDATE, async(chatId) => {
        if(chatId.toPeerId(true) !== this.peerId) {
          return;
        }
        const middleware = this.middlewareHelperLoader.get();
        const chatFull = await backend.profile.getFull({peerId: this.peerId});
        if(!middleware()) {
          return;
        }
        const participants = chatFull.participants;
        const processedPeerIds = new Set();
        for(const participant of participants.participants) {
          const peerId = backend.model.participant.peerId(participant);
          processedPeerIds.add(peerId);
          onChatParticipant(participant, peerId, undefined);
        }
        this.participants.forEach((participant, peerId) => {
          if(!processedPeerIds.has(peerId)) {
            onChatParticipant(participant, peerId, false);
          }
        });
      }));
    }

    options.middleware.onDestroy(() => {
      this.destroy();
    });
    if(!options.noInstantLoad) {
      this.loadFirst();
    }
    if(!hadScrollable) {
      this.scrollable.append(...this.children);
    }
  }

  loadFirst() {
    if(this.loadedFirst) {
      return;
    }
    this.loadedFirst = true;
    setTimeout(() => {
      const getResultsPromise = this.getMoreResults();
      if(this.onFirstRender) {
        getResultsPromise.then(() => {
          this.onFirstRender();
        });
      }
    }, 0);
  }

  static convertPeerTypes(types) {
    const isPeerTypeMap = {
      bots: 'isBot',
      users: 'isRegularUser',
      groups: 'isAnyGroup',
      channels: 'isBroadcast'
    };
    return types.map((type) => isPeerTypeMap[type]);
  }

  setLimit(limit, callback) {
    this.limit = limit;
    this.limitCallback = callback;
  }

  destroy() {
    this.middlewareHelper.destroy();
    this.emptySearchPlaceholderMiddlewareHelper?.destroy();
    this.listenerSetter.removeAll();
    this.dialogsPlaceholder?.removeWithoutUnmounting();
    this.selectorSearch?.destroy();
    this.inputSearch?.remove();
  }

  deletePeerId(peerId) {
    const el = this.list.querySelector(`[data-peer-id="${peerId}"]`);
    const dialogElement = el?.dialogElement;
    if(dialogElement) {
      dialogElement.remove();
    } else {
      el?.remove();
    }
    this.renderedPeerIds.delete(peerId);
    if(!this.promise) {
      this.processPlaceholderOnResults();
    }
  }

  _setFolderId(value) {
    this.folderId = (value ? FOLDER_ID_ALL : this.selectedFolderId) ?? FOLDER_ID_ALL;
  }

  clearInput() {
    this.inputSearch.value = '';
    this.onInput();
  }

  async testSelfSearch(query) {
    const myId = backend.session.peekMyId();
    const user = await backend.peers.get(myId);
    if(!user) {
      return false;
    }
    const index = new SearchIndex({
      clearBadChars: true,
      ignoreCase: true,
      latinize: true,
      includeTag: true
    });
    const text = [
      backend.model.peer.firstName(user),
      backend.model.peer.lastName(user),
      user.phone,
      ...backend.model.peer.activeUsernames(user),
      'Saved Messages'
    ].filter(Boolean).join(' ');
    index.indexObject(myId, text);
    return index.search(query).has(myId);
  }

  async renderSaved() {
    if(!this.exceptSelf &&
      !this.offsetIndex &&
      this.folderId === FOLDER_ID_ALL &&
      this.peerType.includes('dialogs') &&
      (!this.query || (await this.testSelfSearch(this.query)))) {
      await this.renderResultsFunc([backend.session.peekMyId()]);
    }
  }

  getTempId(type) {
    this.tempIds[type] ??= 0;
    const tempId = ++this.tempIds[type];
    return {
      tempId,
      middleware: () => this.tempIds[type] === tempId
    };
  }

  getMoreDialogs() {
    return getMoreDialogs(this);
  }

  filterByRights(peerId) {
    return filterPeerByRights(this, peerId);
  }

  canLoadContacts() {
    return canLoadContacts(this);
  }

  getMoreContacts() {
    return getMoreContacts(this);
  }

  getMoreChannelParticipants() {
    return getMoreChannelParticipants(this);
  }

  _getMoreCustom() {
    return getMoreCustomPeers(this);
  }

  _getMoreResults() {
    if(!this.query && !this.prependedPeerIds && this.prependPeerIds?.length) {
      this.prependedPeerIds = true;
      return Promise.resolve(this.renderResultsFunc(this.prependPeerIds))
        .then(() => this._getMoreResults());
    }
    if(this.peerType.includes('dialogs') && !this.loadedWhat.archived) {
      return this.getMoreSomething('dialogs');
    }
    if((this.peerType.includes('contacts') || this.peerType.includes('dialogs')) && !this.loadedWhat.contacts && this.canLoadContacts()) {
      return this.getMoreSomething('contacts');
    }
    if(this.peerType.includes('channelParticipants') && !this.loadedWhat.channelParticipants) {
      return this.getMoreSomething('channelParticipants');
    }
    if(this.peerType.includes('custom') && !this.loadedWhat.custom) {
      return this.getMoreSomething('custom');
    }
  }

  getMoreResults() {
    if(this.promise) {
      return this.promise;
    }
    const loadPromise = this._getMoreResults();
    if(!loadPromise) {
      this.processPlaceholderOnResults();
      return Promise.resolve();
    }
    const middleware = this.middlewareHelperLoader.get();
    const promise = this.promise = loadPromise.catch((err) => {
      console.error('get more result error', err);
    }).then(() => {
      if(this.promise === promise) {
        this.promise = undefined;
      }
      if(middleware()) {
        if(this.oldList) {
          this.oldList.replaceWith(this.list);
          this.oldList = undefined;
        }
        const loadedWhatValues = Object.values(this.loadedWhat);
        const loadedAll = loadedWhatValues.every((v) => v);
        const length = this.list.childElementCount;
        if(loadedAll && !length) {
          this.dialogsPlaceholder?.detach(length);
          return this.processPlaceholderOnResults();
        } else if(length || loadedAll) {
          this.dialogsPlaceholder?.detach(length);
          this.emptySearchPlaceholderHideSetter?.(true);
        }
      }
      this.checkForTriggers();
      return this.promise;
    });
    return promise;
  }

  getMoreSomething(peerType) {
    const map = {
      dialogs: this.getMoreDialogs,
      contacts: this.getMoreContacts,
      channelParticipants: this.getMoreChannelParticipants,
      custom: this._getMoreCustom
    };
    return map[peerType].call(this);
  }

  renderResults(peerIds, append) {
    return renderSelectPeersResults(this, peerIds, append);
  }

  renderGridResults(peerIds, append) {
    return renderSelectPeersGridResults(this, peerIds, append);
  }

  wrapSubtitle(peerId) {
    return wrapSelectPeerSubtitle(this, peerId);
  }

  checkbox(selected, color = 'secondary') {
    const checkboxField = new CheckboxField({
      round: this.design === 'round',
      color
    });
    if(selected) {
      checkboxField.input.checked = selected;
    }
    return checkboxField.label;
  }

  add({key, title, scroll = true, fireOnChange = true, fallbackIcon}) {
    if(this.limit && this.selected.size >= this.limit) {
      this.limitCallback?.();
      return false;
    }
    const added = !this.selected.has(key);
    this.selected.add(key);
    if(added) {
      this.changes.push({key, add: true});
    }
    if(this.multiSelect !== 'enabled' || !this.input) {
      fireOnChange && this.dispatchOnChange();
      return this.multiSelect !== 'disabled';
    }
    if(this.query.trim()) {
      this.clearInput();
    }
    if(!this.showSelectedChips) {
      fireOnChange && this.dispatchOnChange();
      return true;
    }
    const rendered = this.selectorSearch.addChip({
      key,
      middleware: this.middlewareHelper.get(),
      title,
      scroll,
      fallbackIcon,
      primary: true
    });
    fireOnChange && this.dispatchOnChange();
    return rendered;
  }

  remove(key, fireOnChange = true) {
    if(this.multiSelect !== 'enabled') {
      return false;
    }
    const removed = this.selected.delete(key);
    if(removed) {
      this.changes.push({key, add: false});
    }
    fireOnChange && this.dispatchOnChange();
    if(this.selectorSearch) {
      this.selectorSearch.removeChip(key);
    }
    return true;
  }

  getSelected() {
    return [...this.selected];
  }

  replaceSelection(values) {
    if(this.multiSelect !== 'enabled') {
      return;
    }
    const selected = new Set(values.map((value) => '' + value));
    this.selected.clear();
    this.changes = [];
    values.forEach((value) => this.selected.add(value));
    this.container.querySelectorAll('[data-peer-id]').forEach((element) => {
      const key = element.dataset.peerId;
      const checkbox = element.querySelector('input[type="checkbox"]');
      if(checkbox) {
        checkbox.checked = selected.has(key);
      }
      if(element.classList.contains('selector-recipient-grid-card')) {
        element.setAttribute('aria-pressed', String(selected.has(key)));
      }
    });
  }

  getElementByKey(key) {
    return this.container.querySelector(`.row[data-peer-id="${key}"]`);
  }

  toggleElementCheckboxByKey(key, checked) {
    const checkboxes = this.findCheckboxes(key);
    const value = checked === undefined ? undefined : checked;
    checkboxes.forEach((checkbox) => {
      checkbox.checked = value ?? !checkbox.checked;
      const card = checkbox.closest('.selector-recipient-grid-card');
      if(card) {
        card.setAttribute('aria-pressed', String(checkbox.checked));
      }
    });
  }

  addBatch(values) {
    if(!values.length) {
      return;
    }
    values.forEach((value) => {
      this.add({
        key: value,
        scroll: false,
        fireOnChange: false
      });
      this.toggleElementCheckboxByKey(value, true);
    });
    this.dispatchOnChange();
  }

  removeBatch(values, fireOnChange = true) {
    if(!values.length) {
      return;
    }
    values.forEach((value) => {
      this.remove(value, false);
      this.toggleElementCheckboxByKey(value, false);
    });
    if(fireOnChange) {
      this.dispatchOnChange();
    }
  }

  dispatchOnChange() {
    const changes = this.changes;
    this.changes = [];
    this.onChange?.(this.selected.size, changes);
    if(!this.selected.size && this.multiSelectWasHidden) {
      this.setMultiSelectMode('hidden');
    }
  }

  findCheckboxes(key) {
    const query = `[data-peer-id="${key}"] input`;
    return [this.container].flatMap((c) => [...c.querySelectorAll(query)]);
  }

  addInitial(values) {
    if(!values?.length) {
      return;
    }
    this.addBatch(values);
    this.selectorSearch && window.requestAnimationFrame(() => {
      this.selectorSearch.scrollToInput(FocusDirection.Static);
    });
  }

  setMultiSelectMode(mode) {
    this.multiSelect = mode;
    this.container.classList.toggle('selector-multiselect-hidden', mode === 'hidden');
  }

  setFolderId(folderId) {
    const willBeFolderId = folderId || undefined;
    if(this.selectedFolderId === willBeFolderId) {
      return;
    }
    this.selectedFolderId = willBeFolderId;
    if(!this.loadedFirst) {
      this._setFolderId('');
      return;
    }
    this.query = '\x01';
    this.onInput();
  }
}

AppSelectPeers.renderEntity = SelectorSearch.renderEntity;
export default AppSelectPeers;
