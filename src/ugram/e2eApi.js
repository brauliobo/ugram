import { applyUgramUx } from '@/ugram/ux';
import { matchesShadowHide } from '@/ugram/features/shadowHide';
import { getForwardFlags } from '@/ugram/features/messageTools';
import { isRecordExpired } from '@/host/retention';
export function installUgramE2E() {
    window.__ugramE2E = {
        applyUgramUx,
        matchesShadowHide,
        getForwardFlags,
        isRecordExpired
    };
}
