var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import appDialogsManager from '@lib/appDialogsManager';
import rootScope from '@lib/rootScope';
import Scrollable from '@components/scrollable';
import {FocusDirection} from '@helpers/fastSmoothScroll';
import CheckboxField from '@components/checkboxField';
import {i18n} from '@lib/langPack';
import findUpAttribute from '@helpers/dom/findUpAttribute';
import cancelEvent from '@helpers/dom/cancelEvent';
import windowSize from '@helpers/windowSize';
import {attachClickEvent, simulateClickEvent} from '@helpers/dom/clickEvent';
import filterUnique from '@helpers/array/filterUnique';
import safeAssign from '@helpers/object/safeAssign';
import filterAsync from '@helpers/array/filterAsync';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import getChatMembersString from '@components/wrappers/getChatMembersString';
import getUserStatusString from '@components/wrappers/getUserStatusString';
import canSendToUser from '@appManagers/utils/users/canSendToUser';
import hasRights from '@appManagers/utils/chats/hasRights';
import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import SettingSection from '@components/settingSection';
import emptyPlaceholder from '@components/emptyPlaceholder';
import {getMiddleware} from '@helpers/middleware';
import DialogsPlaceholder from '@helpers/dialogsPlaceholder';
import ListenerSetter from '@helpers/listenerSetter';
import Icon from '@components/icon';
import wrapEmojiText from '@richTextProcessor/wrapEmojiText';
import apiManagerProxy from '@lib/apiManagerProxy';
import {hideToast, toastNew} from '@components/toast';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import anchorCallback from '@helpers/dom/anchorCallback';
import SelectorSearch from '@components/selectorSearch';
import PopupPremium from '@components/popups/premium';
import formatNumber from '@helpers/number/formatNumber';
import namedPromises from '@helpers/namedPromises';
import createContextMenu from '@helpers/dom/createContextMenu';
import {FOLDER_ID_ALL, REAL_FOLDERS} from '@lib/appManagers/constants';
import {avatarNew} from '@components/avatarNew';
// TODO: правильная сортировка для addMembers, т.е. для peerType: 'contacts', потому что там идут сначала контакты - потом неконтакты, а должно всё сортироваться по имени
class AppSelectPeers {
    constructor(options) {
        var _a, _b, _c, _d, _f, _g, _h;
        this.container = document.createElement('div');
        this.list = appDialogsManager.createChatList( /* {
          handheldsSize: 66,
          avatarSize: 48
        } */);
        // public selected: {[peerId: PeerId]: HTMLElement} = {};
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
            var _a, _b, _c, _d;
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
                // @ts-ignore
                ++this.tempIds[i];
            }
            // Keep the currently mounted list reference until the new search resolves.
            // ??= so that rapid re-typing doesn't overwrite the in-DOM list with a
            // detached one from a still-pending previous search.
            (_a = this.oldList) !== null && _a !== void 0 ? _a : (this.oldList = this.list);
            this.list = appDialogsManager.createChatList();
            this.promise = undefined;
            this.query = value;
            (_b = this.onSearchChange) === null || _b === void 0 ? void 0 : _b.call(this, value);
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
            // Only force the section open (hiding the empty placeholder) when there's
            // actually previous content to show during the new search. If the previous
            // search was empty, leave the placeholder visible — its query text is
            // updated by processPlaceholderOnResults once the new search resolves.
            if((_c = this.oldList) === null || _c === void 0 ? void 0 : _c.childElementCount) {
                (_d = this.emptySearchPlaceholderHideSetter) === null || _d === void 0 ? void 0 : _d.call(this, true);
            }
            this.getMoreResults();
        };
        this.checkForTriggers = () => {
            this.scrollable.checkForTriggers();
        };
        this.processPlaceholderOnResults = () => {
            var _a, _b, _c, _d;
            const length = this.list.childElementCount;
            if(!length) {
                if(!this.emptySearchPlaceholderMiddlewareHelper) {
                    this.emptySearchPlaceholderMiddlewareHelper = getMiddleware();
                    const middleware = this.emptySearchPlaceholderMiddlewareHelper.get();
                    const state = {query: this.query, hide: false};
                    const update = () => {
                        const description = state.query.trim() ?
                            i18n('RequestJoin.List.SearchEmpty', [wrapEmojiText(state.query)]) :
                            i18n('Search.EmptyQuery');
                        this.emptySearchPlaceholder?.querySelector('.selector-empty-placeholder-description')?.replaceChildren(description);
                        this.emptySearchPlaceholder?.classList.toggle('hide', state.hide);
                        this.section.container.classList.toggle('is-visible', state.hide);
                    };
                    this.emptySearchPlaceholderQuerySetter = (query) => {
                        state.query = query;
                        update();
                    };
                    this.emptySearchPlaceholderHideSetter = (hide) => {
                        state.hide = !!hide;
                        update();
                    };
                    emptyPlaceholder({
                        middleware,
                        title: () => i18n('SearchEmptyViewTitle'),
                        description: () => state.query.trim() ?
                            i18n('RequestJoin.List.SearchEmpty', [wrapEmojiText(state.query)]) :
                            i18n('Search.EmptyQuery'),
                        hide: () => state.hide
                    }).then((container) => {
                        if(!middleware()) {
                            return;
                        }
                        this.emptySearchPlaceholder = container;
                        this.heightContainer.append(container);
                        update();
                    });
                    return;
                }
                else {
                    (_a = this.dialogsPlaceholder) === null || _a === void 0 ? void 0 : _a.detach(length);
                    this.emptySearchPlaceholderHideSetter(false);
                    this.emptySearchPlaceholderQuerySetter(this.query);
                }
            }
            else {
                (_b = this.dialogsPlaceholder) === null || _b === void 0 ? void 0 : _b.detach(length);
                (_c = this.emptySearchPlaceholderHideSetter) === null || _c === void 0 ? void 0 : _c.call(this, true);
                (_d = this.emptySearchPlaceholderQuerySetter) === null || _d === void 0 ? void 0 : _d.call(this, this.query);
            }
        };
        safeAssign(this, options);
        if(typeof (options.multiSelect) === 'boolean') {
            this.multiSelect = options.multiSelect ? 'enabled' : 'disabled';
        }
        (_a = this.listenerSetter) !== null && _a !== void 0 ? _a : (this.listenerSetter = new ListenerSetter());
        (_b = this.checkboxSide) !== null && _b !== void 0 ? _b : (this.checkboxSide = 'right');
        (_c = this.exceptSelf) !== null && _c !== void 0 ? _c : (this.exceptSelf = false);
        (_d = this.meAsSaved) !== null && _d !== void 0 ? _d : (this.meAsSaved = !(this.peerType.length === 1 && this.peerType[0] === 'channelParticipants'));
        this.headerSearch = /* this.multiSelect !== 'disabled' &&  */ !this.noSearch;
        // this.noSearch ??= !this.multiSelect;
        (_f = this.excludePeerIds) !== null && _f !== void 0 ? _f : (this.excludePeerIds = new Set());
        (_g = this.showSelectedChips) !== null && _g !== void 0 ? _g : (this.showSelectedChips = true);
        if(this.exceptSelf)
            this.excludePeerIds.add(rootScope.myId);
        this.children = [];
        this.middlewareHelper = options.middleware.create();
        this.middlewareHelperLoader = this.middlewareHelper.get().create();
        if(!this.noPlaceholder)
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
        this.container.classList.add('selector', 'selector-' + this.design, 'selector-' + this.checkboxSide);
        this.setMultiSelectMode(this.multiSelect);
        this.multiSelectWasHidden = this.multiSelect === 'hidden';
        const f = (this.renderResultsFunc || (this.recipientGrid ? this.renderGridResults : this.renderResults)).bind(this);
        this.renderResultsFunc = (peerIds, append) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            const middleware = this.middlewareHelperLoader.get();
            if(this.needSwitchList) {
                this.needSwitchList = false;
            }
            peerIds = peerIds.filter((peerId) => {
                var _a;
                if(this.excludePeerIds.has(peerId)) {
                    return false;
                }
                if(options.excludeMonoforums) {
                    const chat = apiManagerProxy.getChat(peerId.toChatId());
                    if((chat === null || chat === void 0 ? void 0 : chat._) === 'channel' && ((_a = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _a === void 0 ? void 0 : _a.monoforum))
                        return false;
                }
                if(options.excludeBotforums && apiManagerProxy.isBotforum(peerId))
                    return false;
                const notRendered = !this.renderedPeerIds.has(peerId);
                if(notRendered)
                    this.renderedPeerIds.add(peerId);
                return notRendered;
            });
            if(this.filterPeerTypeBy) {
                const isFunction = typeof (this.filterPeerTypeBy) === 'function';
                peerIds = yield filterAsync(peerIds, (peerId) => __awaiter(this, void 0, void 0, function* () {
                    if(peerId.isPeerId()) {
                        if(isFunction) {
                            const peer = yield this.managers.appPeersManager.getPeer(peerId);
                            return this.filterPeerTypeBy(peer);
                        }
                        else {
                            for(const method of this.filterPeerTypeBy) {
                                if(yield this.managers.appPeersManager[method](peerId)) {
                                    return true;
                                }
                            }
                        }
                        return false;
                    }
                    return true;
                }));
                if(!middleware()) {
                    return;
                }
            }
            yield f(peerIds, append);
            if(!middleware()) {
                return;
            }
            // Mount the new list only when we're not waiting on a search promise.
            // The search promise's then() handles the in-flight case. This branch
            // covers callers that invoke renderResultsFunc directly (e.g. realtime
            // chat_participant updates) outside of any pending search.
            if(this.oldList && !this.promise) {
                this.oldList.replaceWith(this.list);
                this.oldList = undefined;
            }
            if(!this.promise) {
                this.processPlaceholderOnResults();
            }
            if((_a = this.chatRightsActions) === null || _a === void 0 ? void 0 : _a.some((action) => action.startsWith('send_'))) {
                Promise.all(peerIds.map((peerId) => __awaiter(this, void 0, void 0, function* () {
                    const userId = peerId.toUserId();
                    const {requirement, starsAmount, canManageDirectMessages} = yield namedPromises({
                        requirement: this.managers.appUsersManager.getRequirementToContact(userId),
                        starsAmount: this.managers.appPeersManager.getStarsAmount(peerId),
                        canManageDirectMessages: peerId.isAnyChat() && this.managers.appChatsManager.canManageDirectMessages(peerId.toChatId())
                    });
                    return {peerId, userId, requirement, requiredStars: starsAmount, canManageDirectMessages};
                }))).then((result) => {
                    var _a;
                    for(const {peerId, requirement, requiredStars, canManageDirectMessages} of result) {
                        this.starsAmountByPeer.set(peerId.toPeerId(false), +requiredStars || 0);
                        const element = this.getElementByKey(peerId.toPeerId(false));
                        if(!element) {
                            continue;
                        }
                        if((requirement === null || requirement === void 0 ? void 0 : requirement._) === 'requirementToContactPremium') {
                            const lock = Icon('premium_lock', 'selector-premium-lock');
                            element.append(lock);
                            element.classList.add('is-premium-locked');
                        }
                        else if(+requiredStars && !canManageDirectMessages) {
                            const starsAmount = formatNumber(+requiredStars, 1);
                            const starsBadge = document.createElement('span');
                            starsBadge.classList.add('stars-badge-base', 'dialog-stars-badge');
                            const starsBadgeStars = document.createElement('span');
                            starsBadgeStars.append(starsAmount + '');
                            starsBadge.append(Icon('star', 'stars-badge-base__icon'), starsBadgeStars);
                            element.append(starsBadge);
                        }
                    }
                    (_a = this.onStarsAmountUpdate) === null || _a === void 0 ? void 0 : _a.call(this);
                });
            }
        });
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
        // it can't have full height then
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
                    if(this.freezed)
                        return;
                    const li = this.getElementByKey(key);
                    if(!li) {
                        this.remove(key);
                    }
                    else {
                        simulateClickEvent(li);
                    }
                }
            });
            this.searchSection = this.selectorSearch.section;
            this.inputSearch = this.selectorSearch.inputSearch;
            this.input = this.selectorSearch.input;
            this.children.unshift(this.selectorSearch.gradient, this.selectorSearch.section.container);
        }
        else {
            this.scrollable.attachBorderListeners();
        }
        attachClickEvent(this.container, (e) => __awaiter(this, void 0, void 0, function* () {
            const target = findUpAttribute(e.target, 'data-peer-id');
            if(!target ||
                (!target.classList.contains('row') && !target.classList.contains('btn-primary')) // * exception for 'includedChats' buttons
            )
                return;
            cancelEvent(e);
            if(this.freezed)
                return;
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
                const result = yield this.onSelect(key, adding, e);
                if(result === false) {
                    return;
                }
            }
            const result = adding ? this.add({key}) : this.remove(key);
            if(!result) {
                return;
            }
            this.toggleElementCheckboxByKey(key, adding);
        }));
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
                findElement: (e) => findUpAttribute(e.target, 'data-peer-id'),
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
            }
            else {
                this.participants.delete(peerId);
            }
            if(needAdd) {
                this.renderResultsFunc([peerId], false);
            }
            else {
                this.deletePeerId(peerId);
            }
        };
        if(this.channelParticipantsUpdateFilter)
            this.listenerSetter.add(rootScope)('chat_participant', (update) => {
                var _a;
                if(update.channel_id.toPeerId(true) !== ((_a = this.channelParticipantsUpdatePeerId) !== null && _a !== void 0 ? _a : this.peerId)) {
                    return;
                }
                onChatParticipant(update.new_participant, update.user_id.toPeerId(false));
            });
        if(this.channelParticipantsUpdateFilter &&
            ((_h = apiManagerProxy.getPeer(this.peerId)) === null || _h === void 0 ? void 0 : _h._) === 'chat') {
            this.listenerSetter.add(rootScope)('chat_full_update', (chatId) => __awaiter(this, void 0, void 0, function* () {
                if(chatId.toPeerId(true) !== this.peerId) {
                    return;
                }
                const middleware = this.middlewareHelperLoader.get();
                const chatFull = yield this.managers.appProfileManager.getChatFull(this.peerId.toChatId());
                if(!middleware()) {
                    return;
                }
                const participants = chatFull.participants;
                const processedPeerIds = new Set();
                for(const participant of participants.participants) {
                    const peerId = participant.user_id.toPeerId(false);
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
        // WARNING TIMEOUT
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
        const filterPeerTypeBy = types.map((type) => isPeerTypeMap[type]);
        return filterPeerTypeBy;
    }
    setLimit(limit, callback) {
        this.limit = limit;
        this.limitCallback = callback;
    }
    destroy() {
        var _a, _b, _c, _d;
        this.middlewareHelper.destroy();
        (_a = this.emptySearchPlaceholderMiddlewareHelper) === null || _a === void 0 ? void 0 : _a.destroy();
        this.listenerSetter.removeAll();
        (_b = this.dialogsPlaceholder) === null || _b === void 0 ? void 0 : _b.removeWithoutUnmounting();
        (_c = this.selectorSearch) === null || _c === void 0 ? void 0 : _c.destroy();
        (_d = this.inputSearch) === null || _d === void 0 ? void 0 : _d.remove();
    }
    deletePeerId(peerId) {
        const el = this.list.querySelector(`[data-peer-id="${peerId}"]`);
        const dialogElement = el === null || el === void 0 ? void 0 : el.dialogElement;
        if(dialogElement) {
            dialogElement.remove();
        }
        else {
            el === null || el === void 0 ? void 0 : el.remove();
        }
        this.renderedPeerIds.delete(peerId);
        if(!this.promise) {
            this.processPlaceholderOnResults();
        }
    }
    _setFolderId(value) {
        var _a;
        this.folderId = (_a = (value ? FOLDER_ID_ALL : this.selectedFolderId)) !== null && _a !== void 0 ? _a : FOLDER_ID_ALL;
    }
    clearInput() {
        this.inputSearch.value = '';
        this.onInput();
    }
    renderSaved() {
        return __awaiter(this, void 0, void 0, function* () {
            if(!this.exceptSelf &&
                !this.offsetIndex &&
                this.folderId === FOLDER_ID_ALL &&
                this.peerType.includes('dialogs') &&
                (!this.query || (yield this.managers.appUsersManager.testSelfSearch(this.query)))) {
                yield this.renderResultsFunc([rootScope.myId]);
            }
        });
    }
    getTempId(type) {
        var _a;
        var _b;
        (_a = (_b = this.tempIds)[type]) !== null && _a !== void 0 ? _a : (_b[type] = 0);
        const tempId = ++this.tempIds[type];
        return {
            tempId,
            middleware: () => this.tempIds[type] === tempId
        };
    }
    getMoreDialogs() {
        return __awaiter(this, void 0, void 0, function* () {
            if(this.loadedWhat.dialogs && this.loadedWhat.archived) {
                return;
            }
            // в десктопе - сначала без группы, потом архивные, потом контакты без сообщений
            const pageCount = windowSize.height / 56 * 1.25 | 0;
            const {middleware} = this.getTempId('dialogs');
            const promise = this.managers.dialogsStorage.getDialogs({
                query: this.query,
                offsetIndex: this.offsetIndex,
                limit: pageCount,
                filterId: this.folderId,
                skipMigrated: true
            });
            promise.catch(() => {
                if(!middleware()) {
                    return;
                }
                this.loadedWhat[this.loadedWhat.dialogs ? 'archived' : 'dialogs'] = true;
            });
            const value = yield promise;
            if(!middleware()) {
                return;
            }
            let dialogs = value.dialogs;
            if(dialogs.length) {
                const newOffsetIndex = getDialogIndex(dialogs[dialogs.length - 1]) || 0;
                dialogs = dialogs.slice();
                if(this.chatRightsActions) {
                    dialogs = yield filterAsync(dialogs, (d) => this.filterByRights(d.peerId));
                    if(!middleware()) {
                        return;
                    }
                }
                yield this.renderSaved();
                if(!middleware()) {
                    return;
                }
                this.offsetIndex = newOffsetIndex;
            }
            yield this.renderResultsFunc(dialogs.map((dialog) => dialog.peerId));
            if(value.isEnd) {
                if(!this.loadedWhat.dialogs) {
                    yield this.renderSaved();
                    if(!middleware()) {
                        return;
                    }
                    this.loadedWhat.dialogs = true;
                    if(this.selectedFolderId !== undefined) {
                        this.loadedWhat.archived = true;
                    }
                    else {
                        this.offsetIndex = 0;
                        this.folderId = 1;
                        return this.getMoreDialogs();
                    }
                }
                else {
                    this.loadedWhat.archived = true;
                }
                if(this.canLoadContacts()) {
                    return this.getMoreContacts();
                }
            }
            else if(this.renderedPeerIds.size < pageCount) {
                return this.getMoreDialogs();
            }
        });
    }
    filterByRights(peerId) {
        return __awaiter(this, void 0, void 0, function* () {
            const peer = apiManagerProxy.getPeer(peerId);
            if(peerId.isUser()) {
                return this.chatRightsActions[0] !== 'send_plain' || canSendToUser(peer);
            }
            else if(this.chatRightsActions.every((action) => hasRights(peer, action))) {
                return true;
            }
        });
    }
    canLoadContacts() {
        return !(this.loadedWhat.contacts || !REAL_FOLDERS.has(this.folderId));
    }
    getMoreContacts() {
        return __awaiter(this, void 0, void 0, function* () {
            if(!this.canLoadContacts()) {
                return;
            }
            const isGlobalSearch = this.peerType.includes('contacts');
            if(!this.cachedContacts) {
                /* const promises: Promise<any>[] = [appUsersManager.getContacts(this.query)];
                if(!this.peerType.includes('dialogs')) {
                  promises.push(appMessagesManager.getConversationsAll());
                }

                this.promise = Promise.all(promises);
                this.cachedContacts = (await this.promise)[0].slice(); */
                const {middleware} = this.getTempId('contacts');
                const promise = Promise.all([
                    isGlobalSearch ? this.managers.appUsersManager.getContactsPeerIds(this.query) : [],
                    this.query ? this.managers.appUsersManager.searchContacts(this.query) : undefined
                ]);
                promise.catch(() => {
                    if(!middleware()) {
                        return;
                    }
                    this.loadedWhat.contacts = true;
                });
                const [cachedContacts, searchResult] = yield promise;
                if(!middleware()) {
                    return;
                }
                if(searchResult) {
                    // do not add global result if only dialogs needed
                    let resultPeerIds = isGlobalSearch ? searchResult.my_results.concat(searchResult.results) : searchResult.my_results;
                    if(this.chatRightsActions) {
                        resultPeerIds = yield filterAsync(resultPeerIds, (peerId) => this.filterByRights(peerId));
                        if(!middleware()) {
                            return;
                        }
                    }
                    if(!this.peerType.includes('dialogs')) {
                        resultPeerIds = resultPeerIds.filter((peerId) => peerId.isUser());
                    }
                    this.cachedContacts = filterUnique(cachedContacts.concat(resultPeerIds));
                }
                else
                    this.cachedContacts = cachedContacts.slice();
            }
            // if(this.cachedContacts.length) {
            const pageCount = windowSize.height / 56 * 1.25 | 0;
            const arr = this.cachedContacts.splice(0, pageCount);
            yield this.renderResultsFunc(arr);
            // }
            if(!this.cachedContacts.length) {
                this.loadedWhat.contacts = true;
                // need to load non-contacts
                /* if(!this.peerType.includes('dialogs')) {
                  return this.getMoreDialogs();
                } */
            }
        });
    }
    getMoreChannelParticipants() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if(this.loadedWhat.channelParticipants) {
                return;
            }
            const pageCount = 50; // same as in group permissions to use cache
            let filter;
            if(this.channelParticipantsFilter) {
                filter = typeof (this.channelParticipantsFilter) === 'function' ?
                    this.channelParticipantsFilter(this.query) :
                    this.channelParticipantsFilter;
            }
            else {
                filter = {
                    _: 'channelParticipantsSearch',
                    q: this.query
                };
            }
            const {middleware} = this.getTempId('channelParticipants');
            const promise = this.managers.appProfileManager.getParticipants({
                id: this.peerId.toChatId(),
                filter,
                limit: pageCount,
                offset: this.list.childElementCount
            });
            promise.catch(() => {
                if(!middleware()) {
                    return;
                }
                this.loadedWhat.channelParticipants = true;
            });
            const chatParticipants = yield promise;
            if(!middleware()) {
                return;
            }
            const {participants} = chatParticipants;
            const peerIds = participants.map((participant) => {
                const peerId = getParticipantPeerId(participant);
                this.participants.set(peerId, participant);
                return peerId;
            });
            yield this.renderResultsFunc(peerIds);
            const count = (_a = chatParticipants.count) !== null && _a !== void 0 ? _a : participants.length;
            if(this.list.childElementCount >= count || participants.length < pageCount) {
                this.loadedWhat.channelParticipants = true;
            }
        });
    }
    _getMoreCustom() {
        return __awaiter(this, void 0, void 0, function* () {
            if(this.loadedWhat.custom) {
                return;
            }
            const {middleware} = this.getTempId('custom');
            const promise = this.getMoreCustom(this.query, middleware);
            promise.catch(() => {
                if(!middleware()) {
                    return;
                }
                this.loadedWhat.custom = true;
            });
            const res = yield promise;
            if(!middleware()) {
                return;
            }
            const {result, isEnd} = res;
            yield this.renderResultsFunc(result);
            if(isEnd) {
                this.loadedWhat.custom = true;
            }
        });
    }
    _getMoreResults() {
        var _a;
        if(!this.query && !this.prependedPeerIds && ((_a = this.prependPeerIds) === null || _a === void 0 ? void 0 : _a.length)) {
            this.prependedPeerIds = true;
            return Promise.resolve(this.renderResultsFunc(this.prependPeerIds))
                .then(() => this._getMoreResults());
        }
        if((this.peerType.includes('dialogs') /*  || this.loadedWhat.contacts */) && !this.loadedWhat.archived) { // to load non-contacts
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
            var _a, _b, _c;
            if(this.promise === promise) {
                this.promise = undefined;
            }
            if(middleware()) {
                // Search is done — swap the previous list out for the freshly built one.
                if(this.oldList) {
                    this.oldList.replaceWith(this.list);
                    this.oldList = undefined;
                }
                const loadedWhatValues = Object.values(this.loadedWhat);
                const loadedAll = loadedWhatValues.every((v) => v);
                const length = this.list.childElementCount;
                if(loadedAll && !length) {
                    (_a = this.dialogsPlaceholder) === null || _a === void 0 ? void 0 : _a.detach(length);
                    return this.processPlaceholderOnResults();
                }
                else if(length || loadedAll) {
                    (_b = this.dialogsPlaceholder) === null || _b === void 0 ? void 0 : _b.detach(length);
                    (_c = this.emptySearchPlaceholderHideSetter) === null || _c === void 0 ? void 0 : _c.call(this, true);
                }
            }
            this.checkForTriggers(); // set new promise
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
        const promise = map[peerType].call(this);
        return promise;
    }
    renderResults(peerIds, append) {
        return __awaiter(this, void 0, void 0, function* () {
            // console.log('will renderResults:', peerIds);
            // оставим только неконтакты с диалогов
            if(!this.peerType.includes('dialogs') && this.loadedWhat.contacts) {
                peerIds = yield filterAsync(peerIds, (peerId) => {
                    return this.managers.appUsersManager.isNonContactUser(peerId);
                });
            }
            const promises = peerIds.map((key) => __awaiter(this, void 0, void 0, function* () {
                var _a, _b, _c;
                const dialogElement = appDialogsManager.addDialogNew(Object.assign({peerId: (_b = (_a = this.getPeerIdFromKey) === null || _a === void 0 ? void 0 : _a.call(this, key)) !== null && _b !== void 0 ? _b : key, container: this.list, rippleEnabled: this.rippleEnabled, avatarSize: this.avatarSize, meAsSaved: this.meAsSaved, append, wrapOptions: {
                        middleware: this.middlewareHelperLoader.get()
                    }, withStories: this.withStories}, (((_c = this.additionalDialogParams) === null || _c === void 0 ? void 0 : _c.call(this, key)) || {})));
                if(this.getPeerIdFromKey) {
                    dialogElement.container.dataset.peerId = key;
                }
                dialogElement.container.dialogElement = dialogElement;
                const {dom} = dialogElement;
                if(this.multiSelect !== 'disabled') {
                    const selected = this.selected.has(key);
                    const checkbox = this.checkbox(selected);
                    if(this.checkboxSide === 'right') {
                        dom.containerEl.append(checkbox);
                    }
                    else {
                        dom.containerEl.prepend(checkbox);
                    }
                }
                let subtitleEl;
                if(this.getSubtitleForElement) {
                    subtitleEl = yield this.getSubtitleForElement(key);
                }
                if(!subtitleEl) {
                    subtitleEl = yield this.wrapSubtitle(key);
                }
                dom.lastMessageSpan.append(subtitleEl);
                if(this.processElementAfter) {
                    yield this.processElementAfter(key, dialogElement);
                }
            }));
            return Promise.all(promises);
        });
    }
    renderGridResults(peerIds, append) {
        return __awaiter(this, void 0, void 0, function* () {
            const middleware = this.middlewareHelperLoader.get();
            yield Promise.all(peerIds.map((key) => __awaiter(this, void 0, void 0, function* () {
                var _a, _b;
                const peerId = (_b = (_a = this.getPeerIdFromKey) === null || _a === void 0 ? void 0 : _a.call(this, key)) !== null && _b !== void 0 ? _b : key;
                const card = document.createElement('div');
                card.classList.add('row', 'selector-recipient-grid-card');
                card.dataset.peerId = key;
                card.setAttribute('role', 'button');
                card.setAttribute('aria-pressed', String(this.selected.has(key)));
                card.tabIndex = 0;
                this.listenerSetter.add(card)('keydown', (event) => {
                    if(event.repeat || (event.key !== 'Enter' && event.key !== ' ')) {
                        return;
                    }
                    cancelEvent(event);
                    simulateClickEvent(card);
                });
                this.list.append(card);
                const avatarContainer = document.createElement('div');
                avatarContainer.classList.add('selector-recipient-grid-avatar-container');
                const avatar = avatarNew({
                    peerId,
                    size: 72,
                    isDialog: this.meAsSaved,
                    wrapOptions: {
                        middleware
                    },
                    middleware
                });
                avatar.node.classList.add('selector-recipient-grid-avatar');
                avatarContainer.append(avatar.node);
                if(this.multiSelect !== 'disabled') {
                    const checkbox = this.checkbox(this.selected.has(key));
                    checkbox.classList.add('selector-recipient-grid-selection');
                    checkbox.setAttribute('aria-hidden', 'true');
                    avatarContainer.append(checkbox);
                }
                card.append(avatarContainer);
                const title = yield wrapPeerTitle({peerId, dialog: true});
                title.classList.add('selector-recipient-grid-title');
                card.append(title);
                card.setAttribute('aria-label', title.textContent);
                yield avatar.readyThumbPromise;
            })));
        });
    }
    wrapSubtitle(peerId) {
        return __awaiter(this, void 0, void 0, function* () {
            let subtitleEl;
            if(peerId.isAnyChat()) {
                subtitleEl = yield getChatMembersString(peerId.toChatId());
            }
            else if(peerId === rootScope.myId) {
                subtitleEl = i18n(this.selfPresence);
            }
            else {
                subtitleEl = getUserStatusString(yield this.managers.appUsersManager.getUser(peerId.toUserId()));
            }
            return subtitleEl;
        });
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
        var _a;
        if(this.limit && this.selected.size >= this.limit) {
            (_a = this.limitCallback) === null || _a === void 0 ? void 0 : _a.call(this);
            return false;
        }
        // console.trace('add');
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
        const onRemoved = () => {
            const removed = this.selected.delete(key);
            if(removed) {
                this.changes.push({key, add: false});
            }
            fireOnChange && this.dispatchOnChange();
        };
        onRemoved();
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
            checkbox.checked = value !== null && value !== void 0 ? value : !checkbox.checked;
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
        var _a;
        const changes = this.changes;
        this.changes = [];
        // * important order here
        // * onChange should be fired with old multiselect state
        (_a = this.onChange) === null || _a === void 0 ? void 0 : _a.call(this, this.selected.size, changes);
        if(!this.selected.size && this.multiSelectWasHidden) {
            this.setMultiSelectMode('hidden');
        }
    }
    findCheckboxes(key) {
        const query = `[data-peer-id="${key}"] input`;
        const containers = [this.container];
        // if(!this.container.closest('.selector')) {
        //   const selectorSearch = document.querySelector('.selector-search');
        //   if(selectorSearch) containers.push(selectorSearch);
        // }
        return containers.flatMap((c) => [...c.querySelectorAll(query)]);
    }
    addInitial(values) {
        if(!(values === null || values === void 0 ? void 0 : values.length)) {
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
        this.query = '\x01'; // force onInput to detect a change
        this.onInput();
    }
}
AppSelectPeers.renderEntity = SelectorSearch.renderEntity;
export default AppSelectPeers;
