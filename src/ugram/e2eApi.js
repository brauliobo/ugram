import { applyUgramUx } from '@/ugram/ux';
import { compileShadowHide, matchesShadowHide } from '@/ugram/features/shadowHide';
import { getForwardFlags } from '@/ugram/features/messageTools';
import { isRecordExpired } from '@/ugram/features/retention';
import { requestPersistentStorage } from '@/ugram/platform/persistStorage';
export function installUgramE2E() {
    window.__ugramE2E = {
        applyUgramUx,
        compileShadowHide,
        matchesShadowHide,
        getForwardFlags,
        isRecordExpired,
        requestPersistentStorage
    };
}
