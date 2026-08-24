import { isRestricted } from '@helpers/restrictions';
export default function isPeerRestricted(peer, canChangeSensitive) {
    let restrictionReasons = peer === null || peer === void 0 ? void 0 : peer.restriction_reason;
    if (!(restrictionReasons && peer.pFlags.restricted))
        return false;
    if (canChangeSensitive) {
        restrictionReasons = restrictionReasons.filter((reason) => reason.reason !== 'sensitive');
    }
    return isRestricted(restrictionReasons);
}
