var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import rootScope from '@lib/rootScope';
import AppSearchSuper from '@components/appSearchSuper';
import {getSharedMediaFilters, getSharedMediaInputFilter} from '@components/sharedMediaFilters';
import TransitionSlider from '@components/transition';
import {AppEditBotTab, AppEditChatTab, AppEditContactTab, AppEditTopicTab} from '@components/solidJsTabs/tabs';
import Button from '@components/button';
import ButtonIcon from '@components/buttonIcon';
import I18n, {i18n} from '@lib/langPack';
import ButtonCorner from '@components/buttonCorner';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {createPeerProfileMount} from '@components/profile/peerProfileMount';
import showShareContactPicker from '@components/profile/shareContact';
import {showPeerReport} from '@components/popups/reportAd';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import liteMode from '@helpers/liteMode';
import addChatUsers from '@components/addChatUsers';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import ButtonMenuToggle, {createButtonMenuVisibility} from '@components/buttonMenuToggle';
import {useIsFrozen} from '@stores/appState';
import {profileStarGiftsButtonMenu} from '@components/stargifts/profileList';
import {profileStoriesButtonMenu} from '@components/stories/profileList';
import {openAvatarPhotoViewer, openPinnedGiftViewer} from '@components/mediaViewer/profileDetailViewerMount';
import namedPromises from '@helpers/namedPromises';
import hasRights from '@lib/appManagers/utils/chats/hasRights';
import createButtonMenuCheckboxFilters from '@components/buttonMenuCheckboxFilters';
import {useSuperTab} from '@components/solidJsTabs/superTabProvider';
import {useHotReloadGuard} from '@lib/solidjs/hotReloadGuard';
import createContextMenu from '@helpers/dom/createContextMenu';
import findUpClassName from '@helpers/dom/findUpClassName';
import {toastNew} from '@components/toast';
import {canSetMainProfileTabForMediaType, getMediaTypeForProfileTab, getProfileTabForMediaType} from '@components/sharedMediaProfileTab';
const historiesStorage = {};
const MEDIA_COUNTER_LANG_KEYS = {
    photos: 'Photos',
    videos: 'Videos'
};
const SharedMedia = () => {
    const [tab] = useSuperTab();
    const {apiManagerProxy, appImManager, appSidebarRight, showBirthdayPopup} = useHotReloadGuard();
    let hideButtonMenu = false;
    let updateButtonMenuVisibility = () => { };
    const getHistoryStorage = (peerId, threadId) => {
        var _a, _b;
        var _c;
        return (_b = (_c = ((_a = historiesStorage[peerId]) !== null && _a !== void 0 ? _a : (historiesStorage[peerId] = {})))[threadId]) !== null && _b !== void 0 ? _b : (_c[threadId] = {});
    };
    const setQuery = () => {
        var _a;
        var _b;
        const {peerId, threadId} = tab;
        const historyStorage = getHistoryStorage(peerId, threadId);
        historyStorage.inputMessagesFilterEmpty = (_a = (_b = getHistoryStorage(rootScope.myId, peerId)).inputMessagesFilterEmpty) !== null && _a !== void 0 ? _a : (_b.inputMessagesFilterEmpty = []);
        tab.searchSuper.setQuery({
            peerId,
            threadId,
            historyStorage
        });
    };
    const cleanupHTML = () => __awaiter(void 0, void 0, void 0, function* () {
        const isAnyChat = tab.peerId.isAnyChat();
        const [canViewMembers, hasInviteRights] = yield Promise.all([
            isAnyChat ? tab.searchSuper.canViewMembers() : false,
            isAnyChat ? tab.managers.appChatsManager.hasRights(tab.peerId.toChatId(), 'invite_users') : false
        ]);
        return () => {
            editBtn.classList.add('hide');
            tab.searchSuper.cleanupHTML();
            tab.container.classList.toggle('can-add-members', canViewMembers && hasInviteRights);
        };
    });
    const changeTitleKey = () => __awaiter(void 0, void 0, void 0, function* () {
        const {peerId, threadId} = tab;
        const isSavedDialog = !!(peerId === rootScope.myId && threadId);
        const usePeerId = isSavedDialog ? threadId : peerId;
        const {isForum, isBotforum, isBroadcast, isBot, peerTitle} = yield namedPromises({
            isForum: tab.managers.appPeersManager.isForum(usePeerId),
            isBotforum: tab.managers.appPeersManager.isBotforum(usePeerId),
            isBroadcast: tab.managers.appPeersManager.isBroadcast(usePeerId),
            isBot: tab.managers.appPeersManager.isBot(usePeerId),
            peerTitle: wrapPeerTitle({
                peerId,
                threadId: isSavedDialog ? undefined : threadId,
                meAsNotes: isSavedDialog && threadId === rootScope.myId,
                dialog: true
            })
        });
        const titleKey = (() => {
            if((isForum || isBotforum) && threadId) {
                return 'Profile.Info.Topic';
            }
            else if(isBot) {
                return 'Profile.Info.Bot';
            }
            else if(isBroadcast) {
                return 'Profile.Info.Channel';
            }
            else if(usePeerId.isUser()) {
                return 'Profile.Info.User';
            }
            else {
                return 'Profile.Info.Group';
            }
        })();
        return () => {
            titleI18n.compareAndUpdate({
                key: titleKey
            });
            sharedMediaTitle.replaceChildren(peerTitle);
            hideButtonMenu = isSavedDialog;
            updateButtonMenuVisibility();
        };
    });
    function toggleEditBtn(manual) {
        return __awaiter(this, void 0, void 0, function* () {
            const {peerId} = tab;
            let show;
            if(useIsFrozen()) {
                show = false;
            }
            else if(peerId.isUser()) {
                show = peerId !== rootScope.myId && (yield tab.managers.appUsersManager.canEdit(peerId.toUserId()));
            }
            else {
                const chatId = peerId.toChatId();
                const isTopic = tab.threadId && apiManagerProxy.isForum(peerId);
                if(isTopic) {
                    show = yield tab.managers.dialogsStorage.canManageTopic(yield tab.managers.dialogsStorage.getForumTopic(peerId, tab.threadId));
                }
                else {
                    const chat = apiManagerProxy.getChat(chatId);
                    // Mirror tdesktop's EditPeerInfoBox::Available — the Edit button is shown to any
                    // admin, not only those holding the change_info right, so an admin who can manage
                    // members/permissions/etc. can still reach the edit screen.
                    if(chat._ === 'channel') {
                        show = !chat.pFlags.monoforum && (hasRights(chat, 'just_admin') || hasRights(chat, 'change_info'));
                    }
                    else {
                        show = hasRights(chat, 'change_info') || hasRights(chat, 'change_permissions');
                    }
                }
            }
            const callback = () => {
                editBtn.classList.toggle('hide', !show);
            };
            return manual ? callback : callback();
        });
    }
    const fillProfileElements = () => __awaiter(void 0, void 0, void 0, function* () {
        if(!tab.peerChanged) {
            return;
        }
        tab.peerChanged = false;
        const callbacks = yield Promise.all([
            cleanupHTML(),
            toggleEditBtn(true),
            changeTitleKey(),
            (() => {
                if(!tab.noProfile) {
                    const openEditContact = () => {
                        const editTab = appSidebarRight.createTab(AppEditContactTab);
                        editTab.open(tab.peerId);
                        appSidebarRight.toggleSidebar(true);
                    };
                    const profileMount = createPeerProfileMount({
                        actions: {
                            addContact: openEditContact,
                            birthday: () => showBirthdayPopup({suggestForPeer: tab.peerId}),
                            call: () => appImManager.callUser(tab.peerId.toUserId(), 'voice'),
                            edit: openEditContact,
                            message: () => appImManager.setInnerPeer({peerId: tab.peerId}),
                            openAvatar: () => openAvatarPhotoViewer({peerId: tab.peerId}),
                            openGift: (_peerId, gift) => openPinnedGiftViewer({gift, peerId: tab.peerId}),
                            report: () => showPeerReport(tab.peerId),
                            share: () => showShareContactPicker({
                                appImManager,
                                contactPeerId: tab.peerId,
                                managers: tab.managers
                            })
                        },
                        middlewareHelper: tab.middlewareHelper,
                        peerId: tab.peerId,
                        threadId: tab.threadId,
                        isDialog: true,
                        scrollable: tab.scrollable,
                        setCollapsedOn: tab.container,
                        searchSuperContainer: tab.searchSuper.container,
                        onPinnedGiftsChange: (gifts) => {
                            tab.searchSuper.setPinnedGifts(gifts);
                        }
                    });
                    tab.scrollable.append(profileMount.element);
                }
                // * keep same layout
                if(tab.noProfile) {
                    tab.container.classList.add('profile-container');
                    const content = document.createElement('div');
                    content.classList.add('profile-content');
                    tab.searchSuper.container.replaceWith(content);
                    content.append(tab.searchSuper.container);
                }
                return () => { };
            })()
        ]);
        return () => {
            callbacks.forEach((callback) => {
                callback === null || callback === void 0 ? void 0 : callback();
            });
        };
    });
    const loadSidebarMedia = (single, justLoad) => {
        return tab.searchSuper.load(single, justLoad);
    };
    const setSearchTab = (type) => {
        const idx = tab.searchSuper.mediaTabs.findIndex((t) => t.type === type);
        if(idx === -1)
            return;
        tab.searchSuper.selectTab(idx);
    };
    const setLoadMutex = (promise) => {
        tab.searchSuper.loadMutex = promise;
    };
    const _renderNewMessage = (message, peerId = message.peerId, threadId) => {
        var _a;
        const historyStorage = (_a = historiesStorage[peerId]) === null || _a === void 0 ? void 0 : _a[threadId];
        if(!historyStorage)
            return;
        for(const mediaTab of tab.searchSuper.mediaTabs) {
            const inputFilter = mediaTab.inputFilter;
            const history = historyStorage[inputFilter];
            if(!history) {
                continue;
            }
            let filtered;
            if(mediaTab.type === 'saved') {
                filtered = [message].filter((message) => {
                    const savedPeerId = message.saved_peer_id;
                    return savedPeerId &&
                        getPeerId(savedPeerId) === tab.searchSuper.searchContext.peerId &&
                        !history.some((m) => m.mid === message.mid);
                });
            }
            else {
                filtered = tab.searchSuper.filterMessagesByType([message], inputFilter);
            }
            if(!filtered.length) {
                continue;
            }
            const toInsert = filtered
                .filter((message) => !history.find((m) => m.mid === message.mid && m.peerId === message.peerId))
                .map((message) => ({mid: message.mid, peerId: message.peerId}));
            history.unshift(...toInsert);
            if((mediaTab.type === 'saved' ? tab.peerId === threadId : tab.peerId === peerId) &&
                tab.searchSuper.usedFromHistory[inputFilter] !== -1 &&
                tab.threadId === threadId) {
                tab.searchSuper.usedFromHistory[inputFilter] += filtered.length;
                tab.searchSuper.performSearchResult({messages: filtered, mediaTab, append: false}).then((length) => {
                    tab.searchSuper.setCounter(mediaTab.type, tab.searchSuper.counters[mediaTab.type] + length);
                });
            }
        }
    };
    const renderNewMessage = (message) => __awaiter(void 0, void 0, void 0, function* () {
        const {peerId} = message;
        const isForum = yield tab.managers.appPeersManager.isForum(peerId);
        const threadId = getMessageThreadId(message, {isForum});
        if(tab.peerId === peerId && tab.threadId === threadId) {
            tab.searchSuper.updateMediaCountersByMessage(message, 1);
        }
        _renderNewMessage(message);
        if(threadId) {
            _renderNewMessage(message, undefined, threadId);
        }
    });
    const _deleteDeletedMessages = (historyStorage, peerId, mids, threadId) => {
        const notFound = new Set();
        for(const mid of mids) {
            for(const mediaTab of tab.searchSuper.mediaTabs) {
                const inputFilter = mediaTab.inputFilter;
                const history = historyStorage[inputFilter];
                if(!history)
                    continue;
                const isGood = mediaTab.type === 'saved' ?
                    tab.peerId === threadId :
                    tab.peerId === peerId && tab.threadId === threadId;
                const idx = history.findIndex((m) => m.mid === mid);
                if(idx !== -1) {
                    history.splice(idx, 1);
                }
                if(isGood) {
                    const container = tab.searchSuper.tabs[inputFilter];
                    const div = container.querySelector(`[data-mid="${mid}"][data-peer-id="${peerId}"]`);
                    if(div) {
                        if(tab.searchSuper.selection.isSelecting) {
                            tab.searchSuper.selection.toggleByElement(div);
                        }
                        const divs = container.querySelectorAll('[data-mid][data-peer-id]');
                        const idx = Array.from(divs).indexOf(div);
                        div.remove();
                        if(idx !== -1 && tab.searchSuper.usedFromHistory[inputFilter] >= (idx + 1)) {
                            --tab.searchSuper.usedFromHistory[inputFilter];
                        }
                        tab.searchSuper.setCounter(mediaTab.type, tab.searchSuper.counters[mediaTab.type] - 1);
                    }
                    else {
                        notFound.add(mediaTab);
                    }
                }
                // can have element in different tabs somehow
                // break;
            }
        }
        const filters = Array.from(notFound).map((mediaTab) => ({_: mediaTab.inputFilter}));
        if(!filters.length) {
            return;
        }
        const middleware = tab.searchSuper.middleware.get();
        tab.searchSuper.getSearchCounters(filters).then((counters) => {
            if(!middleware()) {
                return;
            }
            notFound.forEach((mediaTab) => {
                const counter = counters.find((c) => c.filter._ === mediaTab.inputFilter);
                if(counter) {
                    tab.searchSuper.setCounter(mediaTab.type, counter.count);
                }
            });
        });
    };
    const deleteDeletedMessages = (peerId, msgs) => {
        const h = historiesStorage[peerId];
        if(!h)
            return;
        const mids = [...msgs.keys()];
        for(const threadId in h) {
            _deleteDeletedMessages(h[threadId], peerId, mids, isNaN(+threadId) ? undefined : +threadId);
        }
        if(tab.peerId === peerId) {
            void tab.searchSuper.refreshMediaCounters();
        }
        tab.scrollable.onScroll();
    };
    // ===== build (the former init body) =====
    tab.container.classList.add('shared-media-container');
    // * header
    const newCloseBtn = Button('btn-icon sidebar-close-button', {noRipple: true});
    tab.closeBtn.replaceWith(newCloseBtn);
    tab.closeBtn = newCloseBtn;
    const animatedCloseIcon = document.createElement('div');
    animatedCloseIcon.classList.add('animated-close-icon');
    newCloseBtn.append(animatedCloseIcon);
    if(tab.isFirst) {
        animatedCloseIcon.classList.add('state-back');
    }
    const createTransitionContainer = () => {
        const transitionContainer = document.createElement('div');
        transitionContainer.className = 'transition slide-fade';
        return transitionContainer;
    };
    const transitionContainer = createTransitionContainer();
    const makeTransitionItem = (titleInner, noCounter, title) => {
        const element = document.createElement('div');
        element.classList.add('transition-item');
        title !== null && title !== void 0 ? title : (title = tab.title.cloneNode());
        title.append(titleInner);
        let subtitle;
        if(noCounter) {
            element.append(title);
        }
        else {
            const rows = document.createElement('div');
            rows.classList.add('sidebar-header__rows');
            subtitle = document.createElement('div');
            subtitle.classList.add('sidebar-header__subtitle');
            rows.append(title, subtitle);
            element.append(rows);
        }
        return {element, title, subtitle};
    };
    const titleI18n = new I18n.IntlElement();
    const transitionFirstItem = makeTransitionItem(titleI18n.element, true, tab.title);
    const editBtn = ButtonIcon('edit');
    let lastMediaTabType;
    const mediaFilters = {
        photos: true,
        videos: true
    };
    let mediaCounters;
    const mediaSubtitle = document.createElement('span');
    mediaSubtitle.append(i18n('Loading'));
    const updateMediaSubtitle = () => {
        if(!mediaCounters) {
            return;
        }
        const enabled = Object.keys(MEDIA_COUNTER_LANG_KEYS)
            .filter((key) => mediaFilters[key]);
        // don't mention a type that has nothing, but never end up with an empty subtitle
        const nonEmpty = enabled.filter((key) => mediaCounters[key]);
        const parts = [];
        for(const key of nonEmpty.length ? nonEmpty : enabled.slice(0, 1)) {
            if(parts.length) {
                parts.push(document.createTextNode(', '));
            }
            parts.push(i18n(MEDIA_COUNTER_LANG_KEYS[key], [mediaCounters[key]]));
        }
        mediaSubtitle.replaceChildren(...parts);
    };
    const applyMediaInputFilter = (inputFilter) => {
        const filters = getSharedMediaFilters(inputFilter);
        Object.assign(mediaFilters, filters);
        mediaFilterCheckboxFields.photos.checked = filters.photos;
        mediaFilterCheckboxFields.videos.checked = filters.videos;
        updateMediaSubtitle();
    };
    const {checkboxFields: mediaFilterCheckboxFields, toggleFilter: toggleMediaFilter} = createButtonMenuCheckboxFilters({
        filterGroups: [['photos', 'videos']],
        getState: () => mediaFilters,
        onChange: (changes) => {
            Object.assign(mediaFilters, changes);
            updateMediaSubtitle();
            const inputFilter = getSharedMediaInputFilter(mediaFilters);
            void tab.searchSuper.setMediaInputFilter(inputFilter).then((restoredInputFilter) => {
                if(restoredInputFilter) {
                    applyMediaInputFilter(restoredInputFilter);
                }
            });
        }
    });
    const btnMenuButtons = [
        {
            icon: 'message',
            text: 'SavedViewAsMessages',
            onClick: () => {
                appImManager.toggleViewAsMessages(rootScope.myId, true);
            },
            verify: () => tab.peerId === rootScope.myId && tab.isFirst
        },
        {
            checkboxField: mediaFilterCheckboxFields.photos,
            text: 'AutoDownloadPhotos',
            onClick: () => toggleMediaFilter('photos'),
            verify: () => lastMediaTabType === 'media'
        },
        {
            checkboxField: mediaFilterCheckboxFields.videos,
            text: 'AutoDownloadVideos',
            onClick: () => toggleMediaFilter('videos'),
            verify: () => lastMediaTabType === 'media'
        },
        ...profileStoriesButtonMenu({
            peerId: tab.peerId,
            slider: tab.slider,
            verify: () => lastMediaTabType === 'stories',
            canEdit: () => {
                if(tab.peerId === rootScope.myId)
                    return true;
                if(tab.peerId.isAnyChat()) {
                    return tab.managers.appChatsManager.hasRights(tab.peerId.toChatId(), 'edit_stories');
                }
                return false;
            }
        }),
        ...profileStarGiftsButtonMenu({
            get store() { return tab.searchSuper.stargiftsStore; },
            get actions() { return tab.searchSuper.stargiftsActions; },
            verify: () => lastMediaTabType === 'gifts',
            peerId: tab.peerId
        })
    ];
    const btnMenu = ButtonMenuToggle({
        listenerSetter: tab.listenerSetter,
        direction: 'bottom-left',
        buttons: btnMenuButtons
    });
    updateButtonMenuVisibility = createButtonMenuVisibility(btnMenu, btnMenuButtons, () => hideButtonMenu);
    transitionFirstItem.element.append(editBtn);
    let TitleIndex;
    (function(TitleIndex) {
        TitleIndex[TitleIndex['Profile'] = 0] = 'Profile';
        TitleIndex[TitleIndex['Media'] = 1] = 'Media';
    })(TitleIndex || (TitleIndex = {}));
    ;
    const transitionSharedMedia = makeTransitionItem(i18n('PeerInfo.SharedMedia'));
    const sharedMediaTitle = transitionSharedMedia.title;
    const sharedMediaTransitionContainer = createTransitionContainer();
    transitionSharedMedia.subtitle.append(sharedMediaTransitionContainer);
    const c = [
        ['savedDialogs', 'SavedDialogsTabCount'],
        ['stories', 'StoriesCount'],
        ['members', 'Members'],
        ['media', 'MediaFiles'],
        ['gifts', 'StarGiftsCount'],
        ['saved', 'SavedMessagesCount'],
        ['files', 'Files'],
        ['links', 'Links'],
        ['music', 'MusicFiles'],
        ['voice', 'Voice'],
        ['groups', 'CommonGroups'],
        ['similar', 'SimilarChannelsCount']
    ];
    const subtitles = new Map();
    sharedMediaTransitionContainer.append(...c.map(([type]) => {
        const element = document.createElement('div');
        element.classList.add('transition-item');
        if(type === 'media') {
            element.append(mediaSubtitle);
        }
        else {
            const subtitle = new I18n.IntlElement({key: 'Loading'});
            subtitles.set(type, subtitle);
            element.append(subtitle.element);
        }
        return element;
    }));
    transitionContainer.append(...[
        transitionFirstItem,
        transitionSharedMedia
    ].map(({element}) => element));
    tab.header.append(transitionContainer, btnMenu);
    // * body
    const HEADER_HEIGHT = 56;
    const ADDITIONAL_OFFSET = 16;
    const OFFSET = HEADER_HEIGHT + ADDITIONAL_OFFSET;
    const BODY_PADDING = 16;
    const cb = tab.scrollable.onAdditionalScroll;
    tab.scrollable.onAdditionalScroll = () => {
        cb === null || cb === void 0 ? void 0 : cb();
        const isSingle = tab.searchSuper.navScrollableContainer.classList.contains('is-single');
        const rect = (isSingle ? tab.searchSuper.container : tab.searchSuper.nav).getBoundingClientRect();
        if(!rect.width)
            return;
        const top = rect.top - 1;
        const isSharedMedia = top <= (OFFSET + BODY_PADDING);
        setIsSharedMedia(isSharedMedia);
        tab.searchSuper.updateScrollDateBadge(isSharedMedia);
    };
    const getTitleIndex = (isSharedMedia = transition.prevId() !== TitleIndex.Profile) => {
        let index = TitleIndex.Profile;
        if(isSharedMedia) {
            index = TitleIndex.Media;
        }
        return index;
    };
    const setIsSharedMedia = (isSharedMedia) => {
        animatedCloseIcon.classList.toggle('state-back', tab.isFirst || isSharedMedia);
        tab.searchSuper.container.classList.toggle('is-full-viewport', isSharedMedia);
        tab.header.classList.toggle('hide-border', isSharedMedia);
        transition(getTitleIndex(isSharedMedia));
        if(isSharedMedia) {
            tab.container.classList.add('header-filled');
        }
        else {
            tab.searchSuper.cleanScrollPositions();
        }
    };
    const transition = TransitionSlider({
        content: transitionContainer,
        type: 'slide-fade',
        transitionTime: 400,
        isHeavy: false
    });
    transition(tab.noProfile ? TitleIndex.Media : TitleIndex.Profile);
    const transitionSubtitle = TransitionSlider({
        content: sharedMediaTransitionContainer,
        type: 'slide-fade',
        transitionTime: 400,
        isHeavy: false
    });
    transitionSubtitle(0);
    attachClickEvent(tab.closeBtn, (e) => {
        if(transition.prevId() && !tab.noProfile) {
            tab.scrollable.scrollIntoViewNew({
                element: tab.scrollable.container.querySelector('.profile-content'),
                position: 'start'
            });
            transition(TitleIndex.Profile);
            if(!tab.isFirst) {
                animatedCloseIcon.classList.remove('state-back');
                tab.container.classList.remove('header-filled');
            }
        }
        else if(!tab.scrollable.isHeavyAnimationInProgress) {
            tab.slider.onCloseBtnClick();
        }
    }, {listenerSetter: tab.listenerSetter});
    attachClickEvent(editBtn, () => __awaiter(void 0, void 0, void 0, function* () {
        let editTab;
        const {peerId, threadId} = tab;
        if(threadId && (yield tab.managers.appPeersManager.isForum(peerId))) {
            editTab = tab.slider.createTab(AppEditTopicTab);
        }
        else if(peerId.isAnyChat()) {
            editTab = tab.slider.createTab(AppEditChatTab);
        }
        else if(yield tab.managers.appUsersManager.isBot(peerId)) {
            editTab = tab.slider.createTab(AppEditBotTab);
        }
        else {
            editTab = tab.slider.createTab(AppEditContactTab);
        }
        if(!editTab) {
            return;
        }
        if(editTab instanceof AppEditTopicTab) {
            editTab.open({peerId, threadId: tab.threadId});
        }
        else if(editTab instanceof AppEditBotTab) {
            editTab.open(peerId);
        }
        else if(editTab instanceof AppEditContactTab) {
            editTab.open(peerId);
        }
        else {
            // all four edit tabs are scaffolds now; their structural types don't
            // subtract from the instanceof union, so cast to the editChat one.
            editTab.open({chatId: peerId.toChatId()});
        }
    }), {listenerSetter: tab.listenerSetter});
    tab.listenerSetter.add(rootScope)('contacts_update', (userId) => {
        if(tab.peerId === userId.toPeerId(false)) {
            toggleEditBtn();
        }
    });
    tab.listenerSetter.add(rootScope)('chat_update', (chatId) => {
        if(tab.peerId === chatId.toPeerId(true)) {
            toggleEditBtn();
        }
    });
    tab.listenerSetter.add(rootScope)('history_multiappend', (message) => {
        renderNewMessage(message);
    });
    tab.listenerSetter.add(rootScope)('history_delete', ({peerId, msgs}) => {
        deleteDeletedMessages(peerId, msgs);
    });
    tab.searchSuper = new AppSearchSuper({
        mediaTabs: [{
                name: 'SharedMedia.SavedDialogs',
                type: 'savedDialogs'
            }, {
                name: 'Stories',
                type: 'stories'
            }, {
                name: 'PeerMedia.Members',
                type: 'members'
            }, {
                inputFilter: 'inputMessagesFilterPhotoVideo',
                name: 'SharedMediaTab2',
                type: 'media'
            }, {
                name: 'SharedMedia.Gifts',
                type: 'gifts'
            }, {
                inputFilter: 'inputMessagesFilterEmpty',
                name: 'SharedMedia.Saved',
                type: 'saved'
            }, {
                inputFilter: 'inputMessagesFilterDocument',
                name: 'SharedFilesTab2',
                type: 'files'
            }, {
                inputFilter: 'inputMessagesFilterUrl',
                name: 'SharedLinksTab2',
                type: 'links'
            }, {
                inputFilter: 'inputMessagesFilterMusic',
                name: 'SharedMusicTab2',
                type: 'music'
            }, {
                inputFilter: 'inputMessagesFilterRoundVoice',
                name: 'SharedVoiceTab2',
                type: 'voice'
            }, {
                name: 'ChatList.Filter.Groups',
                type: 'groups'
            }, {
                name: 'SimilarChannels',
                type: 'similar'
            }],
        scrollable: tab.scrollable,
        onChangeTab: (mediaTab) => {
            transitionSubtitle(c.findIndex((item) => item[0] === mediaTab.type));
            lastMediaTabType = mediaTab.type;
            const timeout = mediaTab.type === 'members' && liteMode.isAvailable('animations') ? 250 : 0;
            setTimeout(() => {
                btnAddMembers.classList.toggle('is-hidden', mediaTab.type !== 'members');
            }, timeout);
            updateButtonMenuVisibility();
        },
        managers: tab.managers,
        onLengthChange: (type, length) => {
            if(type === 'media') {
                return;
            }
            const item = c.find((item) => item[0] === type);
            if(!item) {
                return;
            }
            subtitles.get(type).compareAndUpdate({key: item[1], args: [length]});
        },
        onMediaCountersChange: (counters) => {
            mediaCounters = counters;
            if(!counters) {
                mediaSubtitle.replaceChildren(i18n('Loading'));
                return;
            }
            updateMediaSubtitle();
        },
        openSavedDialogsInner: !tab.isFirst,
        useMainProfileTab: true,
        slider: tab.slider,
        scrollOffset: OFFSET
    });
    let mainProfileTabTarget;
    let mainProfileTabChanging = false;
    const canSetMainProfileTab = () => {
        const mediaTab = mainProfileTabTarget;
        if(!mediaTab ||
            mainProfileTabChanging ||
            tab.threadId ||
            tab.searchSuper.getFirstVisibleMediaTab() === mediaTab) {
            return false;
        }
        let isEditableBroadcast = false;
        if(tab.peerId.isAnyChat()) {
            const chat = apiManagerProxy.getChat(tab.peerId.toChatId());
            isEditableBroadcast = (chat === null || chat === void 0 ? void 0 : chat._) === 'channel' &&
                !!chat.pFlags.broadcast &&
                hasRights(chat, 'change_info');
        }
        return canSetMainProfileTabForMediaType(mediaTab.type, {
            isSelf: tab.peerId === rootScope.myId,
            isSavedMessages: tab.noProfile && tab.peerId === rootScope.myId,
            isEditableBroadcast
        });
    };
    const setMainProfileTab = () => __awaiter(void 0, void 0, void 0, function* () {
        const mediaTab = mainProfileTabTarget;
        const profileTab = mediaTab && getProfileTabForMediaType(mediaTab.type);
        const mediaType = getMediaTypeForProfileTab(profileTab);
        if(!profileTab || !mediaType || mainProfileTabChanging) {
            return;
        }
        const peerId = tab.peerId;
        const previousType = tab.searchSuper.mainMediaTabType;
        const middleware = tab.searchSuper.middleware.get();
        mainProfileTabChanging = true;
        tab.searchSuper.setMainMediaTab(mediaType);
        try {
            const result = yield tab.managers.appProfileManager.setMainProfileTab(peerId, profileTab);
            if(!middleware()) {
                return;
            }
            if(result) {
                toastNew({langPackKey: 'ProfileTab.OrderChanged'});
            }
            else {
                tab.searchSuper.setMainMediaTab(previousType);
                toastNew({langPackKey: 'Error.AnError'});
            }
        }
        catch(_a) {
            if(middleware()) {
                tab.searchSuper.setMainMediaTab(previousType);
                toastNew({langPackKey: 'Error.AnError'});
            }
        }
        finally {
            mainProfileTabChanging = false;
        }
    });
    createContextMenu({
        listenTo: tab.searchSuper.nav,
        findElement: (e) => {
            const target = findUpClassName(e.target, 'menu-horizontal-div-item');
            return (target === null || target === void 0 ? void 0 : target.parentElement) === tab.searchSuper.nav ? target : undefined;
        },
        onOpen: (_, target) => {
            const index = Array.from(tab.searchSuper.nav.children).indexOf(target);
            mainProfileTabTarget = tab.searchSuper.mediaTabs[index];
        },
        onClose: () => {
            mainProfileTabTarget = undefined;
        },
        buttons: [{
                icon: 'pin',
                text: 'ProfileTab.SetAsMain',
                onClick: () => void setMainProfileTab(),
                verify: canSetMainProfileTab
            }],
        listenerSetter: tab.listenerSetter,
        middleware: tab.middlewareHelper.get()
    });
    tab.searchSuper.scrollStartCallback = () => {
        setIsSharedMedia(true);
    };
    if(tab.noProfile) {
        tab.scrollable.append(tab.searchSuper.container);
    }
    const btnAddMembers = ButtonCorner({icon: 'addmember_filled'});
    tab.content.append(btnAddMembers);
    attachClickEvent(btnAddMembers, () => {
        addChatUsers({
            peerId: tab.peerId,
            slider: tab.slider
        });
    }, {listenerSetter: tab.listenerSetter});
    tab._impl = {
        setQuery,
        fillProfileElements,
        loadSidebarMedia,
        setSearchTab,
        setLoadMutex
    };
    return null;
};
export default SharedMedia;
