import {join} from '@lib/langPack';
import deepEqual from '@helpers/object/deepEqual';
import isSameUserId from '@helpers/isSameUserId';
import {changeChatAutomationRecipientMode, excludeChatAutomationUserIds, getChatAutomationRecipientCategoryKeys, getChatAutomationRecipientSectionKinds, makeChatAutomationRecipientsDraft, toBusinessBotRecipients} from '@components/sidebarLeft/tabs/chatAutomationRecipients';
import backend from '@backend';
import {BusinessBotRight} from '@backend/model';

function normalizeBusinessBotUsername(query) {
  return query.trim()
    .replace(/^(?:https?:\/\/)?(?:www\.)?(?:t|telegram)\.me\//i, '')
    .replace(/^@/, '')
    .split(/[/?#]/)[0]
    .match(/^[a-z\d_]+$/i)?.[0];
}
export const CHAT_AUTOMATION_RIGHT_KEYS = [
    BusinessBotRight.REPLY,
    BusinessBotRight.READ_MESSAGES,
    BusinessBotRight.DELETE_SENT_MESSAGES,
    BusinessBotRight.DELETE_RECEIVED_MESSAGES,
    BusinessBotRight.EDIT_NAME,
    BusinessBotRight.EDIT_BIO,
    BusinessBotRight.EDIT_PROFILE_PHOTO,
    BusinessBotRight.EDIT_USERNAME,
    BusinessBotRight.VIEW_GIFTS,
    BusinessBotRight.SELL_GIFTS,
    BusinessBotRight.CHANGE_GIFT_SETTINGS,
    BusinessBotRight.TRANSFER_AND_UPGRADE_GIFTS,
    BusinessBotRight.TRANSFER_STARS,
    BusinessBotRight.MANAGE_STORIES
];
export const CHAT_AUTOMATION_DEFAULT_RIGHTS = new Set([
    BusinessBotRight.REPLY,
    BusinessBotRight.READ_MESSAGES,
    BusinessBotRight.DELETE_SENT_MESSAGES,
    BusinessBotRight.DELETE_RECEIVED_MESSAGES
]);
export const CHAT_AUTOMATION_RIGHT_GROUPS = [{
        id: 'messages',
        title: 'ChatAutomation.ManageMessages',
        fixedRights: ['ChatAutomation.ReadMessages'],
        rights: [
            { key: BusinessBotRight.REPLY, title: 'ChatAutomation.Reply' },
            { key: BusinessBotRight.READ_MESSAGES, title: 'ChatAutomation.MarkRead' },
            { key: BusinessBotRight.DELETE_SENT_MESSAGES, title: 'ChatAutomation.DeleteSent' },
            { key: BusinessBotRight.DELETE_RECEIVED_MESSAGES, title: 'ChatAutomation.DeleteReceived' }
        ]
    }, {
        id: 'profile',
        title: 'ChatAutomation.ManageProfile',
        warning: 'ChatAutomation.UsernameWarning',
        rights: [
            { key: BusinessBotRight.EDIT_NAME, title: 'ChatAutomation.EditName' },
            { key: BusinessBotRight.EDIT_BIO, title: 'ChatAutomation.EditBio' },
            { key: BusinessBotRight.EDIT_PROFILE_PHOTO, title: 'ChatAutomation.EditPhoto' },
            { key: BusinessBotRight.EDIT_USERNAME, title: 'ChatAutomation.EditUsername' }
        ]
    }, {
        id: 'gifts',
        title: 'ChatAutomation.ManageGifts',
        warning: 'ChatAutomation.GiftsAndStarsWarning',
        rights: [
            { key: BusinessBotRight.VIEW_GIFTS, title: 'ChatAutomation.ViewGifts' },
            { key: BusinessBotRight.SELL_GIFTS, title: 'ChatAutomation.SellGifts' },
            { key: BusinessBotRight.CHANGE_GIFT_SETTINGS, title: 'ChatAutomation.ChangeGiftSettings' },
            { key: BusinessBotRight.TRANSFER_AND_UPGRADE_GIFTS, title: 'ChatAutomation.TransferGifts' },
            { key: BusinessBotRight.TRANSFER_STARS, title: 'ChatAutomation.TransferStars' }
        ]
    }, {
        id: 'stories',
        title: 'ChatAutomation.ManageStories',
        standalone: true,
        rights: [
            { key: BusinessBotRight.MANAGE_STORIES, title: 'ChatAutomation.ManageStories' }
        ]
    }];
export const CHAT_AUTOMATION_RECIPIENT_CATEGORIES = [{
        key: 'existingChats',
        icon: 'recent',
        text: 'ChatAutomation.ExistingChats'
    }, {
        key: 'newChats',
        icon: 'adduser',
        text: 'ChatAutomation.NewChats'
    }, {
        key: 'contacts',
        icon: 'user',
        text: 'ChatAutomation.Contacts'
    }, {
        key: 'nonContacts',
        icon: 'noncontacts',
        text: 'ChatAutomation.NonContacts'
    }];
function makeRights(connectedBot) {
    return Object.fromEntries(CHAT_AUTOMATION_RIGHT_KEYS.map((key) => {
        return [
            key,
            connectedBot ? backend.model.peer.hasBusinessBotRight(connectedBot.rights, key) : CHAT_AUTOMATION_DEFAULT_RIGHTS.has(key)
        ];
    }));
}
function makeInitialState(connectedBot) {
    return Object.assign(Object.assign({}, makeChatAutomationRecipientsDraft(connectedBot === null || connectedBot === void 0 ? void 0 : connectedBot.recipients)), { botId: backend.model.peer.connectedBot(connectedBot)?.peerId?.toUserId(), rights: makeRights(connectedBot) });
}
function getWarningKey(key) {
    if (key === BusinessBotRight.EDIT_USERNAME)
        return 'ChatAutomation.UsernameWarning';
    if (key === BusinessBotRight.TRANSFER_STARS)
        return 'ChatAutomation.StarsWarning';
    if (key === BusinessBotRight.TRANSFER_AND_UPGRADE_GIFTS)
        return 'ChatAutomation.GiftsWarning';
}
function getStateSnapshot(state) {
    return {
        botId: state.botId,
        excludeSelected: state.excludeSelected,
        categories: Object.assign({}, state.categories),
        userIds: [...state.userIds],
        excludedUserIds: [...state.excludedUserIds],
        rights: Object.assign({}, state.rights)
    };
}
function toRights(rights) {
    const flags = {};
    CHAT_AUTOMATION_RIGHT_KEYS.forEach((key) => {
        if(rights[key])
            flags[key] = true;
    });
    return backend.model.peer.createBusinessBotRights(flags);
}
function toUserIds(peerIds) {
    return peerIds.map((peerId) => peerId.toUserId());
}
function sameState(first, second) {
    if (!isSameUserId(first.botId, second.botId))
        return false;
    return deepEqual(toBusinessBotRecipients(first), toBusinessBotRecipients(second)) &&
        deepEqual(toRights(first.rights), toRights(second.rights));
}
export function getChatAutomationSaveErrorKey(error) {
    if (error.type === 'BUSINESS_RECIPIENTS_EMPTY')
        return 'ChatAutomation.RecipientsEmpty';
    if (error.type === 'BOT_BUSINESS_MISSING')
        return 'ChatAutomation.BotUnsupported';
    return 'Error.AnError';
}
export function createChatAutomationController(options) {
    const listeners = new Set();
    const initialState = makeInitialState(options.connectedBot);
    let state = getStateSnapshot(initialState);
    let persistedState = getStateSnapshot(initialState);
    let search = {
        query: '',
        editingBotQuery: false,
        searching: false,
        searchFinished: false,
        searchResults: [],
        searchFailed: false
    };
    let saving = false;
    let confirmingPermissions = false;
    let disposed = false;
    let searchTimer;
    let searchRequestId = 0;
    let savePromise;
    let closeAttemptPending = false;
    let navigationCloseRequested = false;
    const getSnapshot = () => (Object.assign(Object.assign(Object.assign({}, getStateSnapshot(state)), search), { saving,
        confirmingPermissions }));
    const emit = () => {
        if (disposed)
            return;
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const hasChanges = () => !sameState(state, persistedState);
    const clearSearch = () => {
        search = Object.assign(Object.assign({}, search), { searching: false, searchFinished: false, searchResults: [], unsupportedUserId: undefined, searchFailed: false });
    };
    const loadBotUsername = (userId, onlyIfEmpty) => {
        void backend.peers.get(userId.toPeerId(false)).then((user) => {
            if(disposed || !isSameUserId(state.botId, userId) || (onlyIfEmpty && search.query) || !backend.model.peer.isUser(user))
                return;
            if (user.username) {
                search = Object.assign(Object.assign({}, search), { query: user.username });
                emit();
            }
        });
    };
    const scheduleSearch = () => {
        if(searchTimer)
            clearTimeout(searchTimer);
        ++searchRequestId;
        if(!search.editingBotQuery || !search.query.trim()) {
            search = {
                ...search,
                searching: false,
                searchFinished: false,
                searchResults: [],
                unsupportedUserId: undefined,
                searchFailed: false
            };
            emit();
            return;
        }
        const requestId = searchRequestId;
        search = {
            ...search,
            searching: true,
            searchFailed: false,
            searchFinished: false
        };
        emit();
        searchTimer = setTimeout(async() => {
            try {
                const result = await backend.business.searchBusinessBots(search.query);
                if(disposed || requestId !== searchRequestId)
                    return;
                search = {
                    ...search,
                    searchResults: result.userIds,
                    unsupportedUserId: result.unsupportedUserId
                };
            } catch{
                if(disposed || requestId !== searchRequestId)
                    return;
                search = {
                    ...search,
                    searchResults: [],
                    unsupportedUserId: undefined,
                    searchFailed: true
                };
            } finally {
                if(!disposed && requestId === searchRequestId) {
                    search = {
                        ...search,
                        searching: false,
                        searchFinished: true
                    };
                    emit();
                }
            }
        }, options.searchDelay ?? 400);
    };
    if (initialState.botId)
        loadBotUsername(initialState.botId, true);
    const controller = {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        hasChanges,
        updateBotQuery(query) {
            search = Object.assign(Object.assign({}, search), { query, editingBotQuery: true });
            scheduleSearch();
        },
        selectBot(userId) {
            const normalizedQuery = normalizeBusinessBotUsername(search.query);
            if (normalizedQuery)
                search = Object.assign(Object.assign({}, search), { query: normalizedQuery });
            if (!isSameUserId(state.botId, userId)) {
                state = Object.assign(Object.assign({}, state), { botId: userId, rights: isSameUserId(persistedState.botId, userId) ? Object.assign({}, persistedState.rights) :
                        makeRights() });
            }
            search = Object.assign(Object.assign({}, search), { editingBotQuery: false, searchResults: [], searchFinished: false });
            emit();
            loadBotUsername(userId, false);
        },
        removeBot() {
            state = Object.assign(Object.assign({}, state), { botId: undefined });
            search = Object.assign(Object.assign({}, search), { editingBotQuery: false, query: '' });
            clearSearch();
            emit();
        },
        setRecipientMode(excludeSelected) {
            if (state.excludeSelected === excludeSelected)
                return;
            state = Object.assign(Object.assign({}, state), changeChatAutomationRecipientMode(state, excludeSelected));
            emit();
        },
        getRecipientSectionKinds() {
            return getChatAutomationRecipientSectionKinds(state.excludeSelected);
        },
        getRecipientSummary(kind, translate) {
            const usesPrimarySelection = kind === 'included' || state.excludeSelected;
            const userIds = usesPrimarySelection ? state.userIds : state.excludedUserIds;
            const categoryKeys = usesPrimarySelection ?
                getChatAutomationRecipientCategoryKeys(!state.excludeSelected) : [];
            const categories = categoryKeys
                .filter((key) => state.categories[key])
                .map((key) => translate(CHAT_AUTOMATION_RECIPIENT_CATEGORIES.find((category) => category.key === key).text));
            const parts = [
                userIds.length ? translate('Users', [userIds.length]) : null,
                ...categories
            ].filter(Boolean);
            return parts.length ? join(parts, false) : translate('ChatAutomation.RecipientSummaryEmpty');
        },
        getPickerOptions(excludeUsersOnly) {
            const editIncluded = !state.excludeSelected;
            const categoryKeys = getChatAutomationRecipientCategoryKeys(editIncluded, excludeUsersOnly);
            return {
                excludeUsersOnly,
                selectedUserIds: [...(excludeUsersOnly ? state.excludedUserIds : state.userIds)],
                selectedExtras: excludeUsersOnly ? [] : categoryKeys.filter((key) => state.categories[key]),
                categoryKeys
            };
        },
        applyRecipientSelection(excludeUsersOnly, peerIds, extras = new Set()) {
            const userIds = toUserIds(peerIds);
            if (excludeUsersOnly) {
                state = Object.assign(Object.assign({}, state), { userIds: excludeChatAutomationUserIds(state.userIds, userIds), excludedUserIds: userIds });
            }
            else {
                state = Object.assign(Object.assign({}, state), { userIds, categories: {
                        existingChats: extras.has('existingChats'),
                        newChats: extras.has('newChats'),
                        contacts: extras.has('contacts'),
                        nonContacts: extras.has('nonContacts')
                    }, excludedUserIds: excludeChatAutomationUserIds(state.excludedUserIds, userIds) });
            }
            emit();
        },
        async setRights(rights, confirm) {
                var _a;
                if (confirmingPermissions)
                    return false;
                const previousRights = Object.assign({}, state.rights);
                const enabled = CHAT_AUTOMATION_RIGHT_KEYS.filter((key) => !previousRights[key] && rights[key]);
                const enabledGroups = new Set(enabled.map((key) => CHAT_AUTOMATION_RIGHT_GROUPS.find((group) => group.rights.some((right) => right.key === key))));
                const warningKey = enabled.length > 1 && enabledGroups.size === 1 ?
                    (_a = [...enabledGroups][0]) === null || _a === void 0 ? void 0 : _a.warning :
                    enabled.map(getWarningKey).find(Boolean);
                if (!warningKey) {
                    state = Object.assign(Object.assign({}, state), { rights: Object.assign({}, rights) });
                    emit();
                    return true;
                }
                confirmingPermissions = true;
                emit();
                try {
                    if (!(await confirm(warningKey)))
                        return false;
                    state = Object.assign(Object.assign({}, state), { rights: Object.assign({}, rights) });
                    return true;
                }
                finally {
                    confirmingPermissions = false;
                    emit();
                }
            },
        isGroupChecked(group) {
            return group.rights.every(({ key }) => state.rights[key]);
        },
        toggleGroup(group, confirm) {
            const checked = controller.isGroupChecked(group);
            const rights = Object.assign({}, state.rights);
            group.rights.forEach(({ key }) => rights[key] = !checked);
            return controller.setRights(rights, confirm);
        },
        toggleRight(key, checked, confirm) {
            return controller.setRights(Object.assign(Object.assign({}, state.rights), { [key]: checked }), confirm);
        },
        save() {
            var _a;
            if (savePromise)
                return savePromise;
            if (!hasChanges())
                return Promise.resolve(true);
            if (state.botId && !state.excludeSelected && !(state.userIds.length + Object.values(state.categories).filter(Boolean).length)) {
                (_a = options.onRecipientsEmpty) === null || _a === void 0 ? void 0 : _a.call(options);
                return Promise.reject(Object.assign(new Error('BUSINESS_RECIPIENTS_EMPTY'), { type: 'BUSINESS_RECIPIENTS_EMPTY' }));
            }
            saving = true;
            const snapshot = getStateSnapshot(state);
            const promise = backend.business.updateConnectedBot({
                botId: snapshot.botId,
                previousBotId: persistedState.botId,
                recipients: toBusinessBotRecipients(snapshot),
                rights: toRights(snapshot.rights)
            })
                .then(() => {
                var _a;
                persistedState = snapshot;
                const isCurrent = !hasChanges();
                if (isCurrent)
                    (_a = options.onSaveSuccess) === null || _a === void 0 ? void 0 : _a.call(options);
                return isCurrent;
            })
                .catch((error) => {
                var _a;
                const typedError = error;
                (_a = options.onSaveError) === null || _a === void 0 ? void 0 : _a.call(options, typedError);
                throw typedError;
            })
                .finally(() => {
                saving = false;
                if (savePromise === promise)
                    savePromise = undefined;
                emit();
            });
            savePromise = promise;
            emit();
            return promise;
        },
        async confirmClose(confirmPendingBot, confirmUnsaved) {
                if (closeAttemptPending)
                    throw new Error('CLOSE_ATTEMPT_PENDING');
                closeAttemptPending = true;
                navigationCloseRequested = true;
                try {
                    if (search.editingBotQuery && (!!search.unsupportedUserId ||
                        search.searchResults.some((userId) => !isSameUserId(userId, state.botId))))
                        await confirmPendingBot();
                    const pendingSave = savePromise;
                    if (pendingSave) {
                        if (!(await pendingSave))
                            throw new Error('CHAT_AUTOMATION_CHANGED_DURING_SAVE');
                    }
                    else {
                        await confirmUnsaved();
                    }
                }
                catch (error) {
                    navigationCloseRequested = false;
                    throw error;
                }
                finally {
                    closeAttemptPending = false;
                }
            },
        saveAndClose(close) {
            if (saving)
                return;
            navigationCloseRequested = false;
            void controller.save().then((isCurrent) => {
                if (isCurrent && !navigationCloseRequested)
                    close();
            }, () => { });
        },
        dispose() {
            if (disposed)
                return;
            disposed = true;
            ++searchRequestId;
            if (searchTimer)
                clearTimeout(searchTimer);
            listeners.clear();
        }
    };
    return controller;
}
