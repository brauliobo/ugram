import createParticipantContextMenu from '@helpers/dom/createParticipantContextMenu';
import showPickUserPopup from '@components/popups/pickUser';
import { createSelectorForParticipants } from './participantsSelector';
import { isRemovedParticipant } from './removedUsersSource';
import backend from '@backend';
import {ChatRight, ParticipantsFilterKind} from '@backend/model';
export default async function createChatRemovedUsersSource(options) {
        const { tab, chatId, middleware } = options;
        const peerId = chatId.toPeerId(true);
        const [chat, isBroadcast] = await Promise.all([
            backend.chats.getChat(chatId),
            backend.chats.isBroadcast(chatId)
        ]);
        let selector;
        return {
            canChangePermissions: backend.model.peer.hasRights(chat, ChatRight.CHANGE_PERMISSIONS),
            caption: isBroadcast ? 'NoBlockedChannel2' : 'NoBlockedGroup2',
            createSelector: (selectorOptions) => {
                const result = createSelectorForParticipants(Object.assign(Object.assign({}, selectorOptions), { peerId, channelParticipantsFilter: (q) => backend.model.input.participantsFilter(ParticipantsFilterKind.KICKED, q), channelParticipantsUpdatePeerId: peerId, channelParticipantsUpdateFilter: isRemovedParticipant }));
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
                        return backend.chats.kickFromChat(chatId, participant);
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
    }
