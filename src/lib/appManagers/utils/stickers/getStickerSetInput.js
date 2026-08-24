import { STICKERS_LOCAL_IDS_SET } from '@lib/appManagers/utils/stickers/constants';
export function getStickerSetInputByLocalId(localId) {
    return {
        _: localId
    };
}
export function getStickerSetInputByStickerSet(stickerSet) {
    if (STICKERS_LOCAL_IDS_SET.has(stickerSet.id)) {
        return getStickerSetInputByLocalId(stickerSet.id);
    }
    return getStickerSetInputById(stickerSet);
}
export function getStickerSetInputById({ id, access_hash }) {
    return {
        _: 'inputStickerSetID',
        id,
        access_hash
    };
}
export function getStickerSetInputByShortName(shortName) {
    return {
        _: 'inputStickerSetShortName',
        short_name: shortName
    };
}
export function getStickerSetInputByDice(emoticon) {
    return {
        _: 'inputStickerSetDice',
        emoticon
    };
}
