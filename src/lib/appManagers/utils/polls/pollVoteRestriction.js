const SUBSCRIBERS_ONLY_ERROR_PATTERNS = [
    'POLL_SUBSCRIBERS_ONLY',
    'POLL_MEMBER_RESTRICTED',
    'VOTE_SUBSCRIBERS_ONLY',
    'SUBSCRIBERS_ONLY',
    'SUBSCRIBER_REQUIRED',
    'SUBSCRIBER_ONLY'
];
const SUBSCRIBERS_JOINED_TOO_RECENTLY_ERROR_PATTERNS = [
    'POLL_SUBSCRIBERS_TOO_RECENT',
    'VOTE_SUBSCRIBERS_TOO_RECENT',
    'SUBSCRIBERS_TOO_RECENT',
    'SUBSCRIBER_TOO_RECENT',
    'JOINED_TOO_RECENTLY',
    '24_HOURS'
];
const COUNTRIES_ERROR_PATTERNS = [
    'POLL_COUNTRIES_ISO2',
    'VOTE_COUNTRIES_ISO2',
    'COUNTRIES_ISO2',
    'COUNTRY_RESTRICTED',
    'COUNTRY_ISO2'
];
export const POLL_VOTE_RESTRICTION_EXPIRY = 10 * 60 * 1000;
const matchesAnyErrorPattern = (errorType, patterns) => patterns.some(pattern => errorType.includes(pattern));
export function isExpiringPollVoteRestriction(restriction) {
    return restriction === 'subscribersOnly' || restriction === 'subscribersJoinedTooRecently';
}
export function isPollVoteRestrictionActive(state, now = Date.now()) {
    return !!state && (!isExpiringPollVoteRestriction(state.restriction) ||
        state.updatedAt + POLL_VOTE_RESTRICTION_EXPIRY > now);
}
export function getActivePollVoteRestriction({ restriction, hasVoted, closed, creator, isRegularMessage }) {
    if (!restriction || hasVoted || closed || creator || !isRegularMessage)
        return;
    return restriction;
}
export function getPollVoteRestrictionPeerId(message) {
    return message.peerId;
}
export function isRegularPollMessage(message, isRegularSurface = true) {
    return isRegularSurface && !!message.mid && message.mid > 0 &&
        !message.pFlags.local && !message.pFlags.is_scheduled;
}
export function getPollVotePrecheckRestriction({ subscribersOnly, countriesIso2, isInChat, phoneCountryIso2 }) {
    if (subscribersOnly && isInChat === false) {
        return 'subscribersOnly';
    }
    const normalizedCountry = phoneCountryIso2 === null || phoneCountryIso2 === void 0 ? void 0 : phoneCountryIso2.trim().toUpperCase();
    if (!normalizedCountry || !(countriesIso2 === null || countriesIso2 === void 0 ? void 0 : countriesIso2.length)) {
        return;
    }
    const isCountryAllowed = countriesIso2.some(country => country.trim().toUpperCase() === normalizedCountry);
    if (!isCountryAllowed) {
        return 'countries';
    }
}
export function parsePollVoteRestrictionError(errorType) {
    const normalizedType = errorType === null || errorType === void 0 ? void 0 : errorType.toUpperCase();
    if (!normalizedType) {
        return;
    }
    if (matchesAnyErrorPattern(normalizedType, SUBSCRIBERS_JOINED_TOO_RECENTLY_ERROR_PATTERNS)) {
        return 'subscribersJoinedTooRecently';
    }
    if (matchesAnyErrorPattern(normalizedType, SUBSCRIBERS_ONLY_ERROR_PATTERNS)) {
        return 'subscribersOnly';
    }
    if (matchesAnyErrorPattern(normalizedType, COUNTRIES_ERROR_PATTERNS)) {
        return 'countries';
    }
}
