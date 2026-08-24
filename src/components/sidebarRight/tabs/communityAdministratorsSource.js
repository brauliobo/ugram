var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import isCommunityAdminCandidate from '@appManagers/utils/communities/isAdminCandidate';
import createCommunityParticipantCandidatesLoader from '@components/communities/createCommunityParticipantCandidatesLoader';
import createCommunityParticipantsLoader, { COMMUNITY_PARTICIPANTS_PAGE_SIZE } from '@components/communities/createCommunityParticipantsLoader';
import showPickUserPopup from '@components/popups/pickUser';
import { openCommunityUserPermissionsTab } from '@components/solidJsTabs/tabs';
import { createSelectorForTab } from './participantsSelector';
export default function createCommunityAdministratorsSource(options) {
    return __awaiter(this, void 0, void 0, function* () {
        const { tab, communityId } = options;
        const canAddAdmins = yield tab.managers.appCommunitiesManager.hasRights(communityId, 'add_admins');
        let selector;
        return {
            canAddAdmins,
            createSelector: (selectorOptions) => {
                const result = createSelectorForTab(Object.assign(Object.assign({}, selectorOptions), { peerType: ['custom'], getMoreCustom: createCommunityParticipantsLoader({
                        communityId,
                        manager: tab.managers.appProfileManager,
                        filter: (q) => ({ _: 'channelParticipantsAdmins', q }),
                        onParticipant: (participantId, participant) => {
                            selector.participants.set(participantId, participant);
                        },
                        limit: COMMUNITY_PARTICIPANTS_PAGE_SIZE
                    }) }));
                selector = result.selector;
                return result;
            },
            openAddAdmin: (openPermissions) => {
                showPickUserPopup({
                    titleLangKey: 'Administrators',
                    peerType: ['custom'],
                    exceptSelf: true,
                    filterPeerTypeBy: isCommunityAdminCandidate,
                    getMoreCustom: createCommunityParticipantCandidatesLoader({
                        communityId,
                        manager: tab.managers.appCommunitiesManager,
                        limit: COMMUNITY_PARTICIPANTS_PAGE_SIZE
                    }),
                    onSelect: (chosen) => {
                        openPermissions(chosen[0].peerId);
                    },
                    placeholder: 'SearchPlaceholder'
                });
            },
            openPermissions: ({ participantId, participant, onUpdated }) => {
                openCommunityUserPermissionsTab(tab.slider, communityId, participantId, participant, onUpdated);
            }
        };
    });
}
