import createParticipantContextMenu from '@helpers/dom/createParticipantContextMenu';
import showPickUserPopup from '@components/popups/pickUser';
import hasRights from '@appManagers/utils/chats/hasRights';
import { createSelectorForParticipants } from './participantsSelector';
import { isRemovedParticipant } from './removedUsersSource';
export default async function createChatRemovedUsersSource(options) {
        const { tab, chatId, middleware } = options;
        const peerId = chatId.toPeerId(true);
        const [chat, isBroadcast] = await Promise.all([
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
    }
