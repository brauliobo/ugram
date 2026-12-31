import confirmationPopup from '@components/confirmationPopup';
import { toastNew } from '@components/toast';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import backend from '@backend';
export function canLeaveCommunity(community) {
    return (community === null || community === void 0 ? void 0 : community._) === 'community' &&
        !community.pFlags.left &&
        !community.pFlags.creator;
}
export default async function leaveCommunityWithConfirmation(options) {
    const { communityId, managers } = options;
    const title = await getPeerTitle({
        peerId: communityId.toPeerId(true),
        plainText: true
    });
    try {
        await confirmationPopup({
            titleLangKey: 'Community.Leave',
            descriptionLangKey: 'Community.LeaveConfirm',
            descriptionLangArgs: [title],
            button: {
                langKey: 'Community.Leave',
                isDanger: true
            }
        });
    }
    catch (_a) {
        return false;
    }
    try {
        await backend.chats.leave(communityId);
        return true;
    }
    catch (error) {
        console.error('leave community error', error);
        toastNew({ langPackKey: 'Error.AnError' });
        return false;
    }
}
