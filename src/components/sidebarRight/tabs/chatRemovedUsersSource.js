var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import createParticipantContextMenu from '@helpers/dom/createParticipantContextMenu';
import showPickUserPopup from '@components/popups/pickUser';
import hasRights from '@appManagers/utils/chats/hasRights';
import { createSelectorForParticipants } from './participantsSelector';
import { isRemovedParticipant } from './removedUsersSource';
export default function createChatRemovedUsersSource(options) {
    return __awaiter(this, void 0, void 0, function* () {
        const { tab, chatId, middleware } = options;
        const peerId = chatId.toPeerId(true);
        const [chat, isBroadcast] = yield Promise.all([
            tab.managers.appChatsManager.getChat(chatId),
            tab.managers.appChatsManager.isBroadcast(chatId)
        ]);
        let selector;
        return {
            canChangePermissions: hasRights(chat, 'change_permissions'),
            caption: isBroadcast ? 'NoBlockedChannel2' : 'NoBlockedGroup2',
            createSelector: (selectorOptions) => {
                const result = createSelectorForParticipants(Object.assign(Object.assign({}, selectorOptions), { peerId, channelParticipantsFilter: (q) => ({
                        _: 'channelParticipantsKicked',
                        q
                    }), channelParticipantsUpdatePeerId: peerId, channelParticipantsUpdateFilter: isRemovedParticipant }));
                selector = result.selector;
                return result;
            },
            openAddParticipant: () => {
                const popup = showPickUserPopup({
                    titleLangKey: 'RemovedUsers',
                    peerType: ['channelParticipants'],
                    peerId,
                    onSelect: (chosen) => {
                        const participant = popup.selector.participants.get(chosen[0].peerId);
                        return tab.managers.appChatsManager.kickFromChat(chatId, participant);
                    },
                    placeholder: 'SearchPlaceholder'
                });
            },
            attachSelectorBehavior: (currentSelector) => {
                createParticipantContextMenu({
                    chatId,
                    listenTo: currentSelector.scrollable.container,
                    participants: currentSelector.participants,
                    slider: tab.slider,
                    middleware
                });
            }
        };
    });
}
