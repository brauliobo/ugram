import copy from '@helpers/object/copy';
import deepEqual from '@helpers/object/deepEqual';
import trimRichText from '@lib/richTextProcessor/trimRichText';
import {createEmptyFolder} from '@components/vueTabs/chatFoldersModel';
import {normalizeFolderEmoticon} from '@components/sidebarLeft/foldersSidebarContent/utils';
const INCLUDE_CATEGORIES = ['contacts', 'non_contacts', 'groups', 'broadcasts', 'bots'];
const EXCLUDE_CATEGORIES = ['exclude_muted', 'exclude_archived', 'exclude_read'];
function getDialogFilter(filter) {
    return filter;
}
function getCategoryKeys(filter, keys) {
    const flags = getDialogFilter(filter).pFlags || {};
    return keys.filter((key) => !!flags[key]);
}
function getPeerCount(filter) {
    var _a, _b;
    const dialogFilter = getDialogFilter(filter);
    return (((_a = dialogFilter.includePeerIds) === null || _a === void 0 ? void 0 : _a.length) || ((_b = dialogFilter.include_peers) === null || _b === void 0 ? void 0 : _b.length) || 0);
}
function normalizeFilterForCompare(filter) {
    const normalized = Object.assign(Object.assign({}, filter), {updatedTime: 0, localId: 0});
    const emoticon = normalizeFolderEmoticon(normalized.emoticon);
    if(emoticon)
        normalized.emoticon = emoticon;
    else
        delete normalized.emoticon;
    return normalized;
}
function sameFilter(left, right) {
    return deepEqual(normalizeFilterForCompare(left), normalizeFilterForCompare(right));
}
export function createEditFolderController(options) {
    const listeners = new Set();
    let disposed = false;
    let filter = copy(options.payload.initFilter || createEmptyFolder());
    let originalFilter = copy(filter);
    let isReady = false;
    let isNew = !filter.id;
    let isSaving = false;
    let isDeleting = false;
    let invites = [];
    let inviteLimit = 0;
    let invitePremiumLimit = 0;
    let validationError;
    const save = async() => {
        const error = validate();
        validationError = error;
        emit();
        if (error || isSaving)
            return undefined;
        setBusy(true, false);
        try {
            const saved = await (isNew ?
                options.managers.filtersStorage.createDialogFilter(filter) :
                options.managers.filtersStorage.updateDialogFilter(filter));
            filter = copy(saved || filter);
            originalFilter = copy(filter);
            isNew = false;
            validationError = undefined;
            emit();
            return filter;
        }
        finally {
            setBusy(false, false);
        }
    };
    const getSnapshot = () => ({
        filter,
        originalFilter,
        emoticon: normalizeFolderEmoticon(filter?.emoticon),
        isReady,
        isNew,
        isDirty: !sameFilter(originalFilter, filter),
        isSaving,
        isDeleting,
        includeCategoryKeys: getCategoryKeys(filter, INCLUDE_CATEGORIES),
        excludeCategoryKeys: getCategoryKeys(filter, EXCLUDE_CATEGORIES),
        excludedPeersVisible: filter._ !== 'dialogFilterChatlist',
        invites: invites.slice(),
        inviteLimit,
        invitePremiumLimit,
        validationError
    });
    const emit = () => {
        if (disposed)
            return;
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const setBusy = (saving, deleting) => {
        isSaving = saving;
        isDeleting = deleting;
        emit();
    };
    const validate = () => {
        if (!filter.title.text.trim())
            return 'name';
        if (!getPeerCount(filter) && !getCategoryKeys(filter, INCLUDE_CATEGORIES).length)
            return 'include';
        return undefined;
    };
    const setFilter = (nextFilter) => {
        filter = copy(nextFilter);
        validationError = undefined;
        emit();
    };
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        async load() {
                const reloads = isNew ? [] : [
                    options.managers.filtersStorage.reloadMissingPeerIds(filter.id, 'pinned_peers'),
                    options.managers.filtersStorage.reloadMissingPeerIds(filter.id, 'include_peers'),
                    options.managers.filtersStorage.reloadMissingPeerIds(filter.id, 'exclude_peers')
                ];
                const invitesPromise = Promise.resolve(options.managers.filtersStorage.getExportedInvites(filter.id)).catch((error) => {
                    if (error.type === 'FILTER_NOT_SUPPORTED')
                        return [];
                    throw error;
                });
                const [limit, premiumLimit, loadedInvites] = await Promise.all([
                    options.managers.apiManager.getLimit('chatlistInvites'),
                    options.managers.apiManager.getLimit('chatlistInvites', true),
                    invitesPromise,
                    ...reloads
                ]);
                if (disposed)
                    return;
                inviteLimit = limit;
                invitePremiumLimit = premiumLimit;
                invites = loadedInvites;
                if (!isNew) {
                    originalFilter = copy(filter);
                }
                isReady = true;
                emit();
            },
        setTitle(title) {
            filter.title = { _: 'textWithEntities', text: title.slice(0, 12), entities: [] };
            validationError = undefined;
            emit();
        },
        setTitleValue(title) {
            filter.title = Object.assign(Object.assign({}, copy(title)), trimRichText(title.text || '', title.entities || []));
            validationError = undefined;
            emit();
        },
        setEmoticon(emoticon) {
            const normalized = normalizeFolderEmoticon(emoticon);
            if(normalized) {
                filter.emoticon = normalized;
            } else {
                delete filter.emoticon;
            }
            validationError = undefined;
            emit();
        },
        toggleCategory(key) {
            const flags = getDialogFilter(filter).pFlags || (getDialogFilter(filter).pFlags = {});
            const flag = key;
            if (flags[flag])
                delete flags[flag];
            else
                flags[flag] = true;
            validationError = undefined;
            emit();
        },
        setFilter,
        validate() {
            validationError = validate();
            emit();
            return validationError;
        },
        save,
        async deleteFolder() {
                if (isDeleting || isNew)
                    return;
                setBusy(false, true);
                try {
                    await options.deleteFolder(filter.id);
                }
                finally {
                    setBusy(false, false);
                }
            },
        async createInvite() {
                var _a;
                if (isSaving || invites.length >= inviteLimit)
                    return undefined;
                if (!filter.title.text.trim()) {
                    validationError = 'name';
                    emit();
                    return undefined;
                }
                if (getCategoryKeys(filter, [...INCLUDE_CATEGORIES, ...EXCLUDE_CATEGORIES]).length) {
                    validationError = 'types';
                    emit();
                    return undefined;
                }
                if ((_a = getDialogFilter(filter).excludePeerIds) === null || _a === void 0 ? void 0 : _a.length) {
                    validationError = 'excluded';
                    emit();
                    return undefined;
                }
                const saved = await save();
                if (!saved)
                    return undefined;
                setBusy(true, false);
                try {
                    const exported = await options.managers.filtersStorage.exportChatlistInvite(Object.assign(Object.assign({}, getDialogFilter(filter)), { _: 'dialogFilterChatlist', pFlags: filter._ === 'dialogFilter' ? { has_my_invites: true } : getDialogFilter(filter).pFlags }));
                    filter = copy(exported.filter);
                    originalFilter = copy(filter);
                    isNew = false;
                    invites = [...invites, exported.invite];
                    validationError = undefined;
                    emit();
                    return exported.invite;
                }
                finally {
                    setBusy(false, false);
                }
            },
        async deleteInvite(invite) {
                await options.managers.filtersStorage.deleteExportedInvite(filter.id, invite.url);
                invites = invites.filter((current) => current.url !== invite.url);
                emit();
            },
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
}
