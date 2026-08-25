var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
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
    return wrapAsyncClickHandler(() => __awaiter(this, void 0, void 0, function* () {
        try {
            const participant = yield rootScope.managers.appProfileManager.getParticipant(tab.payload.channelId, peerId);
            openUserPermissionsTab(tab.slider, tab.payload.channelId, participant, isParticipantAdmin(participant));
            yield pause(200); // wait the open animation too
        }
        catch (_a) {
            toastNew({
                langPackKey: 'AdminRecentActions.UserNotMemberAnymore'
            });
        }
    }));
}
