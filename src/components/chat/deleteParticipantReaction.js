var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import rootScope from '@lib/rootScope';
import PopupElement from '@components/popups';
import PopupDeleteMegagroupMessages from '@components/popups/deleteMegagroupMessages';
export default function deleteParticipantReaction(_a) {
    return __awaiter(this, arguments, void 0, function* ({ message, participantPeerId, knownReaction, isMyReaction, managers, onConfirm }) {
        if (isMyReaction ||
            participantPeerId === rootScope.myId ||
            !(yield managers.appReactionsManager.canDeleteParticipantReactions(message.peerId))) {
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
    });
}
