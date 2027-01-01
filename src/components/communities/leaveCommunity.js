import confirmationPopup from '@components/confirmationPopup';
import { toastNew } from '@components/toast';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import backend from '@backend';
export function canLeaveCommunity(community) {
  return backend.supports('chats.groups') && backend.model.peer.isCommunity(community) &&
    !backend.model.peer.isForbidden(community) &&
    !backend.model.peer.isLeft(community) &&
    !backend.model.peer.isCreator(community);
}
export default async function leaveCommunityWithConfirmation(options) {
    const { communityId } = options;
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
        await backend.chats.leave(communityId.toPeerId(true));
        return true;
    }
    catch (error) {
        console.error('leave community error', error);
        toastNew({ langPackKey: 'Error.AnError' });
        return false;
    }
}
