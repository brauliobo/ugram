import backend from '@backend';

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
  const excludeSelected = recipients ? backend.model.peer.isBusinessRecipientsExcludeSelected(recipients) : true;
  const categories = {
    existingChats: backend.model.peer.isBusinessRecipientsExistingChats(recipients),
    newChats: backend.model.peer.isBusinessRecipientsNewChats(recipients),
    contacts: backend.model.peer.isBusinessRecipientsContacts(recipients),
    nonContacts: backend.model.peer.isBusinessRecipientsNonContacts(recipients)
  };
  const details = recipients ? backend.model.peer.businessRecipientsDetails(recipients) : undefined;
  const excludedUserIds = details ? [...details.excludeUsers] : [];
  const userIds = excludeChatAutomationUserIds(details ? [...details.users] : [], excludedUserIds);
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
  return backend.model.input.businessBotRecipients({
    existingChats: draft.categories.existingChats,
    newChats: draft.categories.newChats,
    contacts: draft.categories.contacts,
    nonContacts: draft.categories.nonContacts,
    excludeSelected: draft.excludeSelected,
    users: userIds,
    excludeUsers: excludedUserIds
  });
}
