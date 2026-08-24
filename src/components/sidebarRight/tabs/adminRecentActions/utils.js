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
export const getPhoto = (message) => {
    var _a, _b, _c;
    if ((message === null || message === void 0 ? void 0 : message._) !== 'message' || ((_a = message === null || message === void 0 ? void 0 : message.media) === null || _a === void 0 ? void 0 : _a._) !== 'messageMediaPhoto' || ((_c = (_b = message === null || message === void 0 ? void 0 : message.media) === null || _b === void 0 ? void 0 : _b.photo) === null || _c === void 0 ? void 0 : _c._) !== 'photo')
        return;
    return message.media.photo;
};
export function diffFlags(prev, next) {
    const prevNorm = (prev !== null && prev !== void 0 ? prev : {});
    const nextNorm = (next !== null && next !== void 0 ? next : {});
    const newFlags = [];
    const oldFlags = [];
    const allKeys = new Set([
        ...Object.keys(prevNorm),
        ...Object.keys(nextNorm)
    ]);
    for (const key of allKeys) {
        const was = prevNorm[key];
        const isNow = nextNorm[key];
        if (!was && isNow) {
            newFlags.push(key);
        }
        else if (was && !isNow) {
            oldFlags.push(key);
        }
    }
    return { new: newFlags, old: oldFlags };
}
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
