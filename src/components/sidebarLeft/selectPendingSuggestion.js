export const PENDING_SUGGESTION_PRIORITY = [
    'frozen',
    'notifications',
    'passkey',
    'birthdayContacts',
    'birthdaySetup'
];
export default function selectPendingSuggestion(available) {
    return PENDING_SUGGESTION_PRIORITY.find((type) => available[type]);
}
