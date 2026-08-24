<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onMounted, onUnmounted, ref } from 'vue';
import { STATE_INIT } from '@config/state';
import { putPreloader } from '@components/putPreloader';
import { createManagerAccess } from '@/vue/adapters/managers';
import authStyles from '@/pages/authFlow.module.scss';
const props = defineProps({
    spec: { type: Object, required: true }
});
const emit = defineEmits(["navigate", "to-im"]);
const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const appStateManager = managerAccess.get('appStateManager');
const preloaderHost = ref(null);
const disposed = ref(false);
function navigateToDefaultState() {
    if (STATE_INIT.authState._ === 'authStateSignQr') {
        emit('navigate', { name: 'signQR' });
    }
    else {
        emit('navigate', { name: 'signIn' });
    }
}
function importWebToken() {
    return __awaiter(this, void 0, void 0, function* () {
        const { dcId, token, tgAddr } = props.spec.payload;
        try {
            const authorization = yield accountManager.importWebTokenAuthorization({ dcId, token });
            if (disposed.value)
                return;
            if (authorization._ === 'auth.authorization') {
                emit('to-im');
            }
            else {
                navigateToDefaultState();
            }
        }
        catch (err) {
            if (disposed.value)
                return;
            if (err.type === 'SESSION_PASSWORD_NEEDED') {
                emit('navigate', { name: 'password' });
            }
            else {
                console.warn('[Auth] web-token authorization import unavailable', err);
                navigateToDefaultState();
            }
        }
        location.hash = (tgAddr === null || tgAddr === void 0 ? void 0 : tgAddr.trim()) ? '#?tgaddr=' + encodeURIComponent(tgAddr) : '';
    });
}
onMounted(() => {
    const data = {
        token: props.spec.payload.token,
        userId: props.spec.payload.userId,
        dcId: props.spec.payload.dcId,
        isTest: props.spec.payload.isTest,
        tgAddr: props.spec.payload.tgAddr
    };
    void appStateManager.pushToState('authState', {
        _: 'authStateSignImport',
        data
    });
    if (preloaderHost.value)
        putPreloader(preloaderHost.value, true);
    void importWebToken();
});
onUnmounted(() => {
    disposed.value = true;
});</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pageSignImport]" data-testid="auth-sign-import-card")
  div(ref="preloaderHost")
</template>
