import createCommunityParticipantCandidatesLoader from '@components/communities/createCommunityParticipantCandidatesLoader';
import createCommunityParticipantsLoader, { COMMUNITY_PARTICIPANTS_PAGE_SIZE } from '@components/communities/createCommunityParticipantsLoader';
import showPickUserPopup from '@components/popups/pickUser';
import { toastNew } from '@components/toast';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import createParticipantContextMenu from '@helpers/dom/createParticipantContextMenu';
import {createSelectorForTab} from './participantsSelector';
import {isRemovedParticipant} from './removedUsersSource';
import backend from '@backend';
import {ChatRight, ParticipantsFilterKind} from '@backend/model';

const makeRemovedParticipant = (participantId) => backend.model.participant.createBanned({
  userId: participantId.toUserId(),
  kickedBy: backend.session.peekMyId().toUserId(),
  date: Math.floor(Date.now() / 1000)
});
export default async function createCommunityRemovedUsersSource(options) {
        const { tab, communityId, middleware } = options;
        const canChangePermissions = await backend.communities.can(communityId.toPeerId(true), ChatRight.BAN_USERS);
        let selector;
        let working = false;
        const syncParticipant = async(participantId, participant) => {
            if (!middleware()) {
                return;
            }
            if (!isRemovedParticipant(participant)) {
                selector.participants.delete(participantId);
                selector.deletePeerId(participantId);
                return;
            }
            const updatedParticipantId = backend.model.participant.peerId(participant);
            selector.participants.set(updatedParticipantId, participant);
            if (!selector.getElementByKey(updatedParticipantId)) {
                await selector.renderResultsFunc([updatedParticipantId], false);
            }
        };
        const getParticipant = async(participantId) => {
            try {
                return await backend.chats.getParticipant(communityId.toPeerId(true), participantId);
            }
            catch (_a) {
                return;
            }
        };
        const runMutation = async(name, callback) => {
            if (working) {
                return;
            }
            working = true;
            try {
                await callback();
            }
            catch (error) {
                console.error(`${name} community participant error`, error);
                toastNew({ langPackKey: 'Error.AnError' });
            }
            finally {
                working = false;
            }
        };
        const banParticipant = (participantId) => {
            return runMutation('ban', async() => {
                const participant = await getParticipant(participantId);
                if (isRemovedParticipant(participant)) {
                    await syncParticipant(participantId, participant);
                    return;
                }
                if(backend.model.participant.isCreator(participant) ||
                    (backend.model.participant.isAdmin(participant) &&
                        !backend.model.participant.canEdit(participant))) {
                    toastNew({ langPackKey: 'AddBannedErrorAdmin' });
                    return;
                }
                const title = await getPeerTitle({
                    peerId: participantId,
                    plainText: true,
                    onlyFirstName: true
                });
                await backend.communities.toggleParticipantBanned({ communityId, participantId });
                const updatedParticipant = await getParticipant(participantId);
                await syncParticipant(participantId, isRemovedParticipant(updatedParticipant) ?
                    updatedParticipant :
                    makeRemovedParticipant(participantId));
                toastNew({
                    langPackKey: 'Community.Banned',
                    langPackArguments: [title]
                });
            });
        };
        const unbanParticipant = (participantId) => {
            return runMutation('unban', async() => {
                await backend.communities.toggleParticipantBanned({
                    communityId,
                    participantId,
                    unban: true
                });
                await syncParticipant(participantId);
            });
        };
        return {
            canChangePermissions,
            caption: 'Community.RemovedUsersInfo',
            createSelector: (selectorOptions) => {
                const result = createSelectorForTab(Object.assign(Object.assign({}, selectorOptions), { peerType: ['custom'], channelParticipantsUpdatePeerId: communityId.toPeerId(true), channelParticipantsUpdateFilter: isRemovedParticipant, getMoreCustom: createCommunityParticipantsLoader({
                        communityId,
                        filter: (q) => backend.model.input.participantsFilter(ParticipantsFilterKind.KICKED, q),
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
                        hasRights: () => backend.communities.can(communityId.toPeerId(true), ChatRight.BAN_USERS),
                        unban: unbanParticipant
                    }
                });
            }
        };
    }
