import { createEffect } from 'solid-js';
import { useCommunity, useJoinedCommunities } from '@stores/communities';
export function shouldCloseCommunityTab(options) {
    const { community } = options;
    if ((community === null || community === void 0 ? void 0 : community._) === 'communityForbidden' ||
        ((community === null || community === void 0 ? void 0 : community._) === 'community' && community.pFlags.left)) {
        return true;
    }
    return options.joinedCommunities !== null &&
        !options.joinedCommunities.some((item) => {
            return item.id.toChatId() === options.communityId;
        });
}
export default function useCommunityTabGuard(tab, communityId) {
    if (!communityId) {
        return;
    }
    const community = useCommunity(() => communityId);
    const joinedCommunities = useJoinedCommunities();
    let closing = false;
    createEffect(() => {
        if (closing ||
            !shouldCloseCommunityTab({
                communityId,
                community: community(),
                joinedCommunities: joinedCommunities()
            })) {
            return;
        }
        closing = true;
        queueMicrotask(() => tab.close());
    });
}
