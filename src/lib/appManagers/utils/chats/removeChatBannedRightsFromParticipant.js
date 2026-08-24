export default function removeChatBannedRightsFromParticipant(chat, rights) {
    if (chat.default_banned_rights && (rights === null || rights === void 0 ? void 0 : rights.pFlags)) {
        rights = structuredClone(rights);
        const defaultBannedRights = chat.default_banned_rights.pFlags;
        for (const key in defaultBannedRights) {
            const flagKey = key;
            if (defaultBannedRights[flagKey])
                delete rights.pFlags[flagKey];
        }
    }
    return rights;
}
