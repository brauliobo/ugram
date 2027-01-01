import createParticipantContextMenu from '@helpers/dom/createParticipantContextMenu';
import { handleChannelsTooMuch } from '@components/popups/channelsTooMuch';
import showPickUserPopup from '@components/popups/pickUser';
import { openUserPermissionsTab } from '@components/solidJsTabs/tabs';
import { createSelectorForParticipants } from './participantsSelector';
import backend from '@backend';
import {ChatRight, ParticipantsFilterKind} from '@backend/model';
export default async function createChatAdministratorsSource(options) {
        var _a;
        const { tab, chatId, middleware } = options;
        const peerId = chatId.toPeerId(true);
        const [chat, isBroadcast, chatFull, appConfig] = await Promise.all([
            backend.chats.getChat(chatId),
            backend.chats.isBroadcast(chatId),
            backend.profile.getChatFull(chatId),
            backend.session.getAppConfig()
        ]);
        const canSeeAntiSpam = !isBroadcast &&
            backend.model.peer.reportedParticipantsCount(chat) >= appConfig.telegram_antispam_group_size_min;
        return {
            canAddAdmins: backend.model.peer.hasRights(chat, ChatRight.ADD_ADMINS),
            antiSpam: canSeeAntiSpam ? {
                checked: backend.model.peer.isAntispam(chatFull),
                disabled: !backend.model.peer.hasRights(chat, ChatRight.DELETE_MESSAGES),
                toggle: (checked) => handleChannelsTooMuch(() => {
                    return backend.chats.setAntiSpam(chatId.toPeerId(true), checked);
                })
            } : undefined,
            createSelector: (selectorOptions) => {
                return createSelectorForParticipants(Object.assign(Object.assign({}, selectorOptions), { peerId, channelParticipantsFilter: (q) => {
                        return backend.model.input.participantsFilter(ParticipantsFilterKind.ADMINS, q);
                    }, channelParticipantsUpdateFilter: (participant) => backend.model.participant.isAdmin(participant) }));
            },
            openAddAdmin: (openPermissions) => {
                const popup = showPickUserPopup({
                    titleLangKey: 'Administrators',
                    peerType: ['channelParticipants'],
                    peerId,
                    onSelect: (chosen) => {
                        const participant = popup.selector.participants.get(chosen[0].peerId);
                        openPermissions(participant);
                    },
                    placeholder: 'SearchPlaceholder'
                });
            },
            openPermissions: ({ participant }) => {
                if (participant) {
                    openUserPermissionsTab(tab.slider, chatId, participant, true);
                }
            },
            attachSelectorBehavior: (selector) => {
                createParticipantContextMenu({
                    chatId,
                    listenTo: selector.scrollable.container,
                    participants: selector.participants,
                    slider: tab.slider,
                    middleware
                });
            }
        };
    }
