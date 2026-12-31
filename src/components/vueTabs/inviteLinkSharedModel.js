import tsNow from '@helpers/tsNow';
import backend from '@backend';
export function isActiveInvite(invite, now = tsNow(true)) {
    if(backend.model.chatInvite.isRevoked(invite)) {
        return false;
    }
    if (invite.expire_date && invite.expire_date <= now) {
        return false;
    }
    if (invite.usage_limit && invite.usage_limit <= (invite.usage || 0)) {
        return false;
    }
    return true;
}
export function inviteTitle(invite) {
    return invite.title || invite.link.split('://').pop() || invite.link;
}
