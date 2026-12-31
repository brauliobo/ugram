import rootScope from '@lib/rootScope';
import PopupElement from '@components/popups';
import PopupDeleteMegagroupMessages from '@components/popups/deleteMegagroupMessages';
import backend from '@backend';
export default async function deleteParticipantReaction({ message, participantPeerId, knownReaction, isMyReaction, managers, onConfirm }) {
    if (isMyReaction ||
        participantPeerId === rootScope.myId ||
        !(await backend.reactions.canDeleteParticipantReactions(message.peerId))) {
        return;
    }
    PopupElement.createPopup(PopupDeleteMegagroupMessages, {
        reaction: {
            message,
            participantPeerId,
            knownReaction
        },
        onConfirm
    });
    return true;
}
