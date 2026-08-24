var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { join } from '@lib/langPack';
import deepEqual from '@helpers/object/deepEqual';
import isSameUserId from '@helpers/isSameUserId';
import { normalizeBusinessBotUsername } from '@appManagers/appBusinessManager';
import { changeChatAutomationRecipientMode, excludeChatAutomationUserIds, getChatAutomationRecipientCategoryKeys, getChatAutomationRecipientSectionKinds, makeChatAutomationRecipientsDraft, toBusinessBotRecipients } from '@components/sidebarLeft/tabs/chatAutomationRecipients';
export const CHAT_AUTOMATION_RIGHT_KEYS = [
    'reply',
    'read_messages',
    'delete_sent_messages',
    'delete_received_messages',
    'edit_name',
    'edit_bio',
    'edit_profile_photo',
    'edit_username',
    'view_gifts',
    'sell_gifts',
    'change_gift_settings',
    'transfer_and_upgrade_gifts',
    'transfer_stars',
    'manage_stories'
];
export const CHAT_AUTOMATION_DEFAULT_RIGHTS = new Set([
    'reply',
    'read_messages',
    'delete_sent_messages',
    'delete_received_messages'
]);
export const CHAT_AUTOMATION_RIGHT_GROUPS = [{
        id: 'messages',
        title: 'ChatAutomation.ManageMessages',
        fixedRights: ['ChatAutomation.ReadMessages'],
        rights: [
            { key: 'reply', title: 'ChatAutomation.Reply' },
            { key: 'read_messages', title: 'ChatAutomation.MarkRead' },
            { key: 'delete_sent_messages', title: 'ChatAutomation.DeleteSent' },
            { key: 'delete_received_messages', title: 'ChatAutomation.DeleteReceived' }
        ]
    }, {
        id: 'profile',
        title: 'ChatAutomation.ManageProfile',
        warning: 'ChatAutomation.UsernameWarning',
        rights: [
            { key: 'edit_name', title: 'ChatAutomation.EditName' },
            { key: 'edit_bio', title: 'ChatAutomation.EditBio' },
            { key: 'edit_profile_photo', title: 'ChatAutomation.EditPhoto' },
            { key: 'edit_username', title: 'ChatAutomation.EditUsername' }
        ]
    }, {
        id: 'gifts',
        title: 'ChatAutomation.ManageGifts',
        warning: 'ChatAutomation.GiftsAndStarsWarning',
        rights: [
            { key: 'view_gifts', title: 'ChatAutomation.ViewGifts' },
            { key: 'sell_gifts', title: 'ChatAutomation.SellGifts' },
            { key: 'change_gift_settings', title: 'ChatAutomation.ChangeGiftSettings' },
            { key: 'transfer_and_upgrade_gifts', title: 'ChatAutomation.TransferGifts' },
            { key: 'transfer_stars', title: 'ChatAutomation.TransferStars' }
        ]
    }, {
        id: 'stories',
        title: 'ChatAutomation.ManageStories',
        standalone: true,
        rights: [
            { key: 'manage_stories', title: 'ChatAutomation.ManageStories' }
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
        var _a, _b;
        return [
            key,
            connectedBot ? !!((_b = (_a = connectedBot.rights) === null || _a === void 0 ? void 0 : _a.pFlags) === null || _b === void 0 ? void 0 : _b[key]) : CHAT_AUTOMATION_DEFAULT_RIGHTS.has(key)
        ];
    }));
}
function makeInitialState(connectedBot) {
    return Object.assign(Object.assign({}, makeChatAutomationRecipientsDraft(connectedBot === null || connectedBot === void 0 ? void 0 : connectedBot.recipients)), { botId: connectedBot === null || connectedBot === void 0 ? void 0 : connectedBot.bot_id, rights: makeRights(connectedBot) });
}
function getWarningKey(key) {
    if (key === 'edit_username')
        return 'ChatAutomation.UsernameWarning';
    if (key === 'transfer_stars')
        return 'ChatAutomation.StarsWarning';
    if (key === 'transfer_and_upgrade_gifts')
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
    const pFlags = {};
    CHAT_AUTOMATION_RIGHT_KEYS.forEach((key) => {
        if (rights[key])
            pFlags[key] = true;
    });
    return { _: 'businessBotRights', pFlags };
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
        void options.managers.appUsersManager.getUser(userId).then((user) => {
            if (disposed || !isSameUserId(state.botId, userId) || (onlyIfEmpty && search.query) || (user === null || user === void 0 ? void 0 : user._) !== 'user')
                return;
            if (user.username) {
                search = Object.assign(Object.assign({}, search), { query: user.username });
                emit();
            }
        });
    };
    const scheduleSearch = () => {
        var _a;
        if (searchTimer)
            clearTimeout(searchTimer);
        ++searchRequestId;
        search = Object.assign(Object.assign({}, search), { searchResults: [], unsupportedUserId: undefined, searchFailed: false, searchFinished: false });
        if (!search.editingBotQuery || !search.query.trim()) {
            search = Object.assign(Object.assign({}, search), { searching: false });
            emit();
            return;
        }
        const requestId = searchRequestId;
        search = Object.assign(Object.assign({}, search), { searching: true });
        emit();
        searchTimer = setTimeout(() => __awaiter(this, void 0, void 0, function* () {
            try {
                const result = yield options.managers.appBusinessManager.searchBusinessBots(search.query);
                if (disposed || requestId !== searchRequestId)
                    return;
                search = Object.assign(Object.assign({}, search), { searchResults: result.userIds, unsupportedUserId: result.unsupportedUserId });
            }
            catch (_a) {
                if (disposed || requestId !== searchRequestId)
                    return;
                search = Object.assign(Object.assign({}, search), { searchFailed: true });
            }
            finally {
                if (!disposed && requestId === searchRequestId) {
                    search = Object.assign(Object.assign({}, search), { searching: false, searchFinished: true });
                    emit();
                }
            }
        }), (_a = options.searchDelay) !== null && _a !== void 0 ? _a : 400);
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
        setRights(rights, confirm) {
            return __awaiter(this, void 0, void 0, function* () {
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
                    if (!(yield confirm(warningKey)))
                        return false;
                    state = Object.assign(Object.assign({}, state), { rights: Object.assign({}, rights) });
                    return true;
                }
                finally {
                    confirmingPermissions = false;
                    emit();
                }
            });
        },
        isGroupChecked(group) {
            return group.rights.every(({ key }) => state.rights[key]);
        },
        isGroupFullySelected(group) {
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
            const promise = options.managers.appBusinessManager.updateConnectedBot({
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
        confirmClose(confirmPendingBot, confirmUnsaved) {
            return __awaiter(this, void 0, void 0, function* () {
                if (closeAttemptPending)
                    throw new Error('CLOSE_ATTEMPT_PENDING');
                closeAttemptPending = true;
                navigationCloseRequested = true;
                try {
                    if (search.editingBotQuery && (!!search.unsupportedUserId ||
                        search.searchResults.some((userId) => !isSameUserId(userId, state.botId))))
                        yield confirmPendingBot();
                    const pendingSave = savePromise;
                    if (pendingSave) {
                        if (!(yield pendingSave))
                            throw new Error('CHAT_AUTOMATION_CHANGED_DURING_SAVE');
                    }
                    else {
                        yield confirmUnsaved();
                    }
                }
                catch (error) {
                    navigationCloseRequested = false;
                    throw error;
                }
                finally {
                    closeAttemptPending = false;
                }
            });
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
