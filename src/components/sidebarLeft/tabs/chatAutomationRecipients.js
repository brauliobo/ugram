const INCLUDED_CATEGORY_KEYS = [
    'newChats',
    'contacts',
    'nonContacts'
];
const EXCLUDED_CATEGORY_KEYS = [
    'existingChats',
    'contacts',
    'nonContacts'
];
export function getChatAutomationRecipientSectionKinds(excludeSelected) {
    return excludeSelected ? ['excluded'] : ['included', 'excluded'];
}
export function getChatAutomationRecipientCategoryKeys(editIncluded, excludeUsersOnly = false) {
    if (excludeUsersOnly)
        return [];
    return editIncluded ? INCLUDED_CATEGORY_KEYS : EXCLUDED_CATEGORY_KEYS;
}
const emptyCategories = () => ({
    existingChats: false,
    newChats: false,
    contacts: false,
    nonContacts: false
});
export function makeChatAutomationRecipientsDraft(recipients) {
    const excludeSelected = recipients ? !!recipients.pFlags.exclude_selected : true;
    const categories = {
        existingChats: !!(recipients === null || recipients === void 0 ? void 0 : recipients.pFlags.existing_chats),
        newChats: !!(recipients === null || recipients === void 0 ? void 0 : recipients.pFlags.new_chats),
        contacts: !!(recipients === null || recipients === void 0 ? void 0 : recipients.pFlags.contacts),
        nonContacts: !!(recipients === null || recipients === void 0 ? void 0 : recipients.pFlags.non_contacts)
    };
    const excludedUserIds = [...((recipients === null || recipients === void 0 ? void 0 : recipients.exclude_users) || [])];
    const userIds = excludeChatAutomationUserIds([...((recipients === null || recipients === void 0 ? void 0 : recipients.users) || [])], excludedUserIds);
    return {
        excludeSelected,
        categories,
        userIds,
        excludedUserIds
    };
}
export function changeChatAutomationRecipientMode(draft, excludeSelected) {
    if (draft.excludeSelected === excludeSelected)
        return draft;
    return {
        excludeSelected,
        categories: emptyCategories(),
        userIds: [],
        excludedUserIds: [...draft.excludedUserIds]
    };
}
export function excludeChatAutomationUserIds(includedUserIds, excludedUserIds) {
    const excluded = new Set(excludedUserIds.map(String));
    return includedUserIds.filter((userId) => !excluded.has(String(userId)));
}
function normalizeChatAutomationUserIds(userIds) {
    const unique = new Map();
    userIds.forEach((userId) => unique.set(String(userId), userId));
    return [...unique.values()].sort((a, b) => {
        const aString = String(a);
        const bString = String(b);
        return aString < bString ? -1 : (aString > bString ? 1 : 0);
    });
}
export function toBusinessBotRecipients(draft) {
    const excludedUserIds = normalizeChatAutomationUserIds(draft.excludedUserIds);
    const userIds = normalizeChatAutomationUserIds(excludeChatAutomationUserIds(draft.userIds, excludedUserIds));
    return {
        _: 'businessBotRecipients',
        pFlags: {
            existing_chats: draft.categories.existingChats || undefined,
            new_chats: draft.categories.newChats || undefined,
            contacts: draft.categories.contacts || undefined,
            non_contacts: draft.categories.nonContacts || undefined,
            exclude_selected: draft.excludeSelected || undefined
        },
        users: userIds.length ? [...userIds] : undefined,
        exclude_users: excludedUserIds.length ?
            excludedUserIds :
            undefined
    };
}
