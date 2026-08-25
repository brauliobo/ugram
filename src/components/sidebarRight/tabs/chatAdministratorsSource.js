import createParticipantContextMenu from '@helpers/dom/createParticipantContextMenu';
import { handleChannelsTooMuch } from '@components/popups/channelsTooMuch';
import showPickUserPopup from '@components/popups/pickUser';
import { openUserPermissionsTab } from '@components/solidJsTabs/tabs';
import hasRights from '@appManagers/utils/chats/hasRights';
import { isParticipantAdmin } from '@appManagers/utils/chats/isParticipantAdmin';
import { createSelectorForParticipants } from './participantsSelector';
export default async function createChatAdministratorsSource(options) {
        var _a;
        const { tab, chatId, middleware } = options;
        const peerId = chatId.toPeerId(true);
        const [chat, isBroadcast, chatFull, appConfig] = await Promise.all([
            tab.managers.appChatsManager.getChat(chatId),
            tab.managers.appChatsManager.isBroadcast(chatId),
            tab.managers.appProfileManager.getChatFull(chatId),
            tab.managers.apiManager.getAppConfig()
        ]);
        const canSeeAntiSpam = !isBroadcast &&
            chat.participants_count >= appConfig.telegram_antispam_group_size_min;
        return {
            canAddAdmins: hasRights(chat, 'add_admins'),
            antiSpam: canSeeAntiSpam ? {
                checked: !!((_a = chatFull === null || chatFull === void 0 ? void 0 : chatFull.pFlags) === null || _a === void 0 ? void 0 : _a.antispam),
                disabled: !hasRights(chat, 'delete_messages'),
                toggle: (checked) => handleChannelsTooMuch(() => {
                    return tab.managers.appChatsManager.toggleAntiSpam(chatId, checked);
                })
            } : undefined,
            createSelector: (selectorOptions) => {
                return createSelectorForParticipants(Object.assign(Object.assign({}, selectorOptions), { peerId, channelParticipantsFilter: (q) => {
                        return { _: 'channelParticipantsAdmins', q };
                    }, channelParticipantsUpdateFilter: isParticipantAdmin }));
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
