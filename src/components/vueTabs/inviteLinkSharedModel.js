import tsNow from '@helpers/tsNow';
import backend from '@backend';
export function isActiveInvite(invite, now = tsNow(true)) {
    if(backend.model.chatInvite.isRevoked(invite)) {
        return false;
    }
    const details = backend.model.chatInvite.linkDetails(invite);
    if (details?.expiresAt && details.expiresAt <= now) {
        return false;
    }
    if (details?.usageLimit && details.usageLimit <= (details.usage || 0)) {
        return false;
    }
    return true;
}
export function inviteTitle(invite) {
    return invite.title || invite.link.split('://').pop() || invite.link;
}
