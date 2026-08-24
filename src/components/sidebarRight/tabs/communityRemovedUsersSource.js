var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import createCommunityParticipantCandidatesLoader from '@components/communities/createCommunityParticipantCandidatesLoader';
import createCommunityParticipantsLoader, { COMMUNITY_PARTICIPANTS_PAGE_SIZE } from '@components/communities/createCommunityParticipantsLoader';
import showPickUserPopup from '@components/popups/pickUser';
import { toastNew } from '@components/toast';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import createParticipantContextMenu from '@helpers/dom/createParticipantContextMenu';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import { isParticipantAdmin, isParticipantCreator } from '@appManagers/utils/chats/isParticipantAdmin';
import rootScope from '@lib/rootScope';
import { createSelectorForTab } from './participantsSelector';
import { isRemovedParticipant } from './removedUsersSource';
const makeRemovedParticipant = (participantId) => ({
    _: 'channelParticipantBanned',
    pFlags: { left: true },
    peer: {
        _: 'peerUser',
        user_id: participantId.toUserId()
    },
    kicked_by: rootScope.myId.toUserId(),
    date: Math.floor(Date.now() / 1000),
    banned_rights: {
        _: 'chatBannedRights',
        pFlags: { view_messages: true },
        until_date: 0
    }
});
export default function createCommunityRemovedUsersSource(options) {
    return __awaiter(this, void 0, void 0, function* () {
        const { tab, communityId, middleware } = options;
        const manager = tab.managers.appCommunitiesManager;
        const participantsManager = tab.managers.appProfileManager;
        const canChangePermissions = yield manager.hasRights(communityId, 'ban_users');
        let selector;
        let working = false;
        const syncParticipant = (participantId, participant) => __awaiter(this, void 0, void 0, function* () {
            if (!middleware()) {
                return;
            }
            if (!isRemovedParticipant(participant)) {
                selector.participants.delete(participantId);
                selector.deletePeerId(participantId);
                return;
            }
            const updatedParticipantId = getParticipantPeerId(participant);
            selector.participants.set(updatedParticipantId, participant);
            if (!selector.getElementByKey(updatedParticipantId)) {
                yield selector.renderResultsFunc([updatedParticipantId], false);
            }
        });
        const getParticipant = (participantId) => __awaiter(this, void 0, void 0, function* () {
            try {
                return yield participantsManager.getChannelParticipant(communityId, participantId);
            }
            catch (_a) {
                return;
            }
        });
        const runMutation = (name, callback) => __awaiter(this, void 0, void 0, function* () {
            if (working) {
                return;
            }
            working = true;
            try {
                yield callback();
            }
            catch (error) {
                console.error(`${name} community participant error`, error);
                toastNew({ langPackKey: 'Error.AnError' });
            }
            finally {
                working = false;
            }
        });
        const banParticipant = (participantId) => {
            return runMutation('ban', () => __awaiter(this, void 0, void 0, function* () {
                const participant = yield getParticipant(participantId);
                if (isRemovedParticipant(participant)) {
                    yield syncParticipant(participantId, participant);
                    return;
                }
                if (isParticipantCreator(participant) ||
                    (isParticipantAdmin(participant) &&
                        !participant
                            .pFlags.can_edit)) {
                    toastNew({ langPackKey: 'AddBannedErrorAdmin' });
                    return;
                }
                const title = yield getPeerTitle({
                    peerId: participantId,
                    plainText: true,
                    onlyFirstName: true
                });
                yield manager.toggleParticipantBanned({ communityId, participantId });
                const updatedParticipant = yield getParticipant(participantId);
                yield syncParticipant(participantId, isRemovedParticipant(updatedParticipant) ?
                    updatedParticipant :
                    makeRemovedParticipant(participantId));
                toastNew({
                    langPackKey: 'Community.Banned',
                    langPackArguments: [title]
                });
            }));
        };
        const unbanParticipant = (participantId) => {
            return runMutation('unban', () => __awaiter(this, void 0, void 0, function* () {
                yield manager.toggleParticipantBanned({
                    communityId,
                    participantId,
                    unban: true
                });
                yield syncParticipant(participantId);
            }));
        };
        return {
            canChangePermissions,
            caption: 'Community.RemovedUsersInfo',
            createSelector: (selectorOptions) => {
                const result = createSelectorForTab(Object.assign(Object.assign({}, selectorOptions), { peerType: ['custom'], channelParticipantsUpdatePeerId: communityId.toPeerId(true), channelParticipantsUpdateFilter: isRemovedParticipant, getMoreCustom: createCommunityParticipantsLoader({
                        communityId,
                        manager: participantsManager,
                        filter: (q) => ({ _: 'channelParticipantsKicked', q }),
                        onParticipant: (participantId, participant) => {
                            selector.participants.set(participantId, participant);
                        },
                        limit: COMMUNITY_PARTICIPANTS_PAGE_SIZE
                    }) }));
                selector = result.selector;
                return result;
            },
            openAddParticipant: () => {
                showPickUserPopup({
                    titleLangKey: 'RemovedUsers',
                    peerType: ['custom'],
                    excludePeerIds: new Set(selector.participants.keys()),
                    getMoreCustom: createCommunityParticipantCandidatesLoader({
                        communityId,
                        manager,
                        limit: COMMUNITY_PARTICIPANTS_PAGE_SIZE,
                        kind: 'ban'
                    }),
                    onSelect: (chosen) => banParticipant(chosen[0].peerId),
                    placeholder: 'SearchPlaceholder'
                });
            },
            attachSelectorBehavior: (currentSelector) => {
                createParticipantContextMenu({
                    listenTo: currentSelector.scrollable.container,
                    slider: tab.slider,
                    chatId: communityId,
                    participants: currentSelector.participants,
                    middleware,
                    bannedParticipantAdapter: {
                        hasRights: () => manager.hasRights(communityId, 'ban_users'),
                        unban: unbanParticipant
                    }
                });
            }
        };
    });
}
