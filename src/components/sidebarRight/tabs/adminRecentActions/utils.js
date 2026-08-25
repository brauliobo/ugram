import pause from '@helpers/schedulers/pause';
import { wrapAsyncClickHandler } from '@helpers/wrapAsyncClickHandler';
import { isParticipantAdmin } from '@appManagers/utils/chats/isParticipantAdmin';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { useSuperTab } from '@components/solidJsTabs/superTabProvider';
import { openUserPermissionsTab } from '@components/solidJsTabs/tabs';
import { toastNew } from '@components/toast';
export {diffFlags, getPhoto} from '@components/sidebarRight/tabs/adminRecentActions/logEntryPrimitives';
export function useParticipantClickHandler(peerId) {
    const { rootScope } = useHotReloadGuard();
    const [tab, allTabs] = useSuperTab();
    return wrapAsyncClickHandler(async() => {
        try {
            const participant = await rootScope.managers.appProfileManager.getParticipant(tab.payload.channelId, peerId);
            openUserPermissionsTab(tab.slider, tab.payload.channelId, participant, isParticipantAdmin(participant));
            await pause(200); // wait the open animation too
        }
        catch (_a) {
            toastNew({
                langPackKey: 'AdminRecentActions.UserNotMemberAnymore'
            });
        }
    });
}
