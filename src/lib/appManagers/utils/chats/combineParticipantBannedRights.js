import copy from '@helpers/object/copy';
export default function combineParticipantBannedRights(chat, rights) {
    if (chat.default_banned_rights) {
        rights = copy(rights);
        const defaultRights = chat.default_banned_rights.pFlags;
        for (const i in defaultRights) {
            // @ts-ignore
            rights.pFlags[i] = defaultRights[i];
        }
    }
    return rights;
}
