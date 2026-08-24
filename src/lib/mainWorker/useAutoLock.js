var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
// SolidJS in worker script 🤯 #ReactSucks
import { createEffect, createRoot, createSignal, onCleanup } from 'solid-js';
import accumulate from '@helpers/array/accumulate';
import DEBUG from '@config/debug';
import commonStateStorage from '@lib/commonStateStorage';
export const useAutoLock = ({ getPort, getIsLocked, onLock }) => createRoot((dispose) => {
    const [areAllIdle, setAreAllIdle] = createSignal(false);
    const [uninteruptableActivities, setUninteruptableActivities] = createSignal(0);
    const uninteruptableActivitiesMap = new Map();
    let autoLockTimeout;
    createEffect(() => {
        const hasActiveTabs = !areAllIdle();
        const activities = uninteruptableActivities();
        let cleaned = false;
        onCleanup(() => {
            cleaned = true;
            self.clearTimeout(autoLockTimeout);
        });
        (() => __awaiter(void 0, void 0, void 0, function* () {
            var _a, _b;
            const settings = yield commonStateStorage.get('settings', false);
            if (cleaned)
                return;
            const passcodeEnabled = ((_a = settings === null || settings === void 0 ? void 0 : settings.passcode) === null || _a === void 0 ? void 0 : _a.enabled) || false;
            const timeoutMins = ((_b = settings === null || settings === void 0 ? void 0 : settings.passcode) === null || _b === void 0 ? void 0 : _b.autoLockTimeoutMins) || null;
            if (!timeoutMins || !passcodeEnabled)
                return;
            if (hasActiveTabs || activities > 0 || getIsLocked())
                return;
            autoLockTimeout = self.setTimeout(() => {
                if (!areAllIdle() || getIsLocked())
                    return;
                onLock();
            }, timeoutMins * 1000 * 60);
            // }, timeoutMins * 1000 * 10); // Please don't forget to comment this back))
        }))();
    });
    function updateActivities() {
        const activities = accumulate(Array.from(uninteruptableActivitiesMap.values()).map(set => set.size), 0);
        if (DEBUG) {
            const activitiesObject = Object.fromEntries(Array.from(uninteruptableActivitiesMap.entries()).map(([, value], idx) => [idx, Array.from(value.values())]));
            getPort().invokeVoid('log', activitiesObject);
        }
        setUninteruptableActivities(activities);
    }
    return {
        dispose,
        toggleUninteruptableActivity: (source, activity, active) => {
            if (!uninteruptableActivitiesMap.has(source))
                uninteruptableActivitiesMap.set(source, new Set());
            if (active)
                uninteruptableActivitiesMap.get(source).add(activity);
            else
                uninteruptableActivitiesMap.get(source).delete(activity);
            updateActivities();
        },
        removeTab: (source) => {
            if (uninteruptableActivitiesMap.delete(source))
                updateActivities();
        },
        setAreAllIdle
    };
});
