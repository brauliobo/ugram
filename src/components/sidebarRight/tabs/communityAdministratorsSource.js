import createCommunityParticipantCandidatesLoader from '@components/communities/createCommunityParticipantCandidatesLoader';
import createCommunityParticipantsLoader, {COMMUNITY_PARTICIPANTS_PAGE_SIZE} from '@components/communities/createCommunityParticipantsLoader';
import showPickUserPopup from '@components/popups/pickUser';
import {openCommunityUserPermissionsTab} from '@components/solidJsTabs/tabs';
import {createSelectorForTab} from './participantsSelector';
import backend from '@backend';
import {ChatRight, ParticipantsFilterKind} from '@backend/model';

export default async function createCommunityAdministratorsSource(options) {
  const {tab, communityId} = options;
  const canAddAdmins = await backend.communities.can(communityId.toPeerId(true), ChatRight.ADD_ADMINS);
  let selector;
  return {
    canAddAdmins,
    createSelector: (selectorOptions) => {
      const result = createSelectorForTab(Object.assign(Object.assign({}, selectorOptions), {
        peerType: ['custom'],
        getMoreCustom: createCommunityParticipantsLoader({
          communityId,
          filter: (q) => backend.model.input.participantsFilter(ParticipantsFilterKind.ADMINS, q),
          onParticipant: (participantId, participant) => {
            selector.participants.set(participantId, participant);
          },
          limit: COMMUNITY_PARTICIPANTS_PAGE_SIZE
        })
      }));
      selector = result.selector;
      return result;
    },
    openAddAdmin: (openPermissions) => {
      showPickUserPopup({
        titleLangKey: 'Administrators',
        peerType: ['custom'],
        exceptSelf: true,
        filterPeerTypeBy: (peer) => backend.model.peer.isCommunityAdminCandidate(peer),
        getMoreCustom: createCommunityParticipantCandidatesLoader({
          communityId,
          limit: COMMUNITY_PARTICIPANTS_PAGE_SIZE
        }),
        onSelect: (chosen) => {
          openPermissions(chosen[0].peerId);
        },
        placeholder: 'SearchPlaceholder'
      });
    },
    openPermissions: ({participantId, participant, onUpdated}) => {
      openCommunityUserPermissionsTab(tab.slider, communityId, participantId, participant, onUpdated);
    }
  };
}
