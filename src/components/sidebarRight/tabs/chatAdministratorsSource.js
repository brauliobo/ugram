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
        const [chat, chatFull, limits] = await Promise.all([
            backend.peers.get(peerId),
            backend.profile.getFull({peerId}),
            backend.session.getLimits()
        ]);
        const isBroadcast = backend.model.peer.isBroadcastChannel(chat);
        const canSeeAntiSpam = !isBroadcast &&
            backend.model.peer.reportedParticipantsCount(chat) >= limits.antiSpamMinGroupSize;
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
