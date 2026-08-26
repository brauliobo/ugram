// Keep auth.sentCode responses stable at the manager boundary.
export function attachAuthCodePhone(sentCode, phoneNumber) {
    if (!sentCode || sentCode._ !== 'auth.sentCode' || sentCode.phone_number) {
        return sentCode;
    }
    return Object.assign({}, sentCode, {phone_number: phoneNumber});
}

// Convert Telegram's auth errors into UI-safe categories without hiding details.
export function mapAuthCodeError(error) {
    const type = String((error && error.type) || error || 'UNKNOWN');
    const flood = type.match(/^FLOOD_WAIT_(\d+)/);
    if (flood) {
        return {kind: 'flood', type, waitTime: +flood[1]};
    }
    switch (type) {
        case 'PHONE_NUMBER_INVALID':
            return {kind: 'invalidPhone', type, waitTime: 0};
        case 'PHONE_NUMBER_FLOOD':
            return {kind: 'phoneFlood', type, waitTime: 0};
        case 'PHONE_NUMBER_BANNED':
            return {kind: 'phoneBanned', type, waitTime: 0};
        case 'UPDATE_APP_TO_LOGIN':
            return {kind: 'appOutdated', type, waitTime: 0};
        case 'SEND_CODE_UNAVAILABLE':
            return {kind: 'unavailable', type, waitTime: 0};
        case 'PHONE_CODE_EXPIRED':
            return {kind: 'expired', type, waitTime: 0};
        case 'PHONE_CODE_EMPTY':
        case 'PHONE_CODE_INVALID':
            return {kind: 'invalidCode', type, waitTime: 0};
        case 'SESSION_PASSWORD_NEEDED':
            return {kind: 'passwordNeeded', type, waitTime: 0};
        default:
            return {kind: 'generic', type, waitTime: 0};
    }
}
