<script setup>
import {onMounted, onUnmounted, ref} from 'vue';
import {STATE_INIT} from '@config/state';
import {putPreloader} from '@components/putPreloader';

import authStyles from '@/pages/authFlow.module.scss';
import backend from '@backend';
import {AuthResultKind, AuthStateKind} from '@backend/model';
const props = defineProps({
    spec: {type: Object, required: true}
});
const emit = defineEmits(['navigate', 'to-im']);

const preloaderHost = ref(null);
const disposed = ref(false);
function navigateToDefaultState() {
    if(backend.model.auth.stateKind(STATE_INIT.authState) === AuthStateKind.SIGN_QR) {
        emit('navigate', {name: 'signQR'});
    }
    else {
        emit('navigate', {name: 'signIn'});
    }
}
async function importWebToken() {
  const {dcId, token, tgAddr} = props.spec.payload;
  try {
    const authorization = await backend.account.importWebTokenAuthorization({dcId, token});
    if(disposed.value) return;
    if(backend.model.auth.resultKind(authorization) === AuthResultKind.AUTHORIZED) {
      emit('to-im');
    } else {
      navigateToDefaultState();
    }
  } catch(err) {
    if(disposed.value) return;
    if(err.type === 'SESSION_PASSWORD_NEEDED') {
      emit('navigate', {name: 'password'});
    } else {
      console.warn('[Auth] web-token authorization import unavailable', err);
      navigateToDefaultState();
    }
  }
  location.hash = tgAddr?.trim() ? '#?tgaddr=' + encodeURIComponent(tgAddr) : '';
}
onMounted(() => {
    const data = {
        token: props.spec.payload.token,
        userId: props.spec.payload.userId,
        dcId: props.spec.payload.dcId,
        isTest: props.spec.payload.isTest,
        tgAddr: props.spec.payload.tgAddr
    };
    void backend.settings.pushToState('authState', backend.model.auth.createState(AuthStateKind.SIGN_IMPORT, {data}));
    if(preloaderHost.value)
        putPreloader(preloaderHost.value, true);
    void importWebToken();
});
onUnmounted(() => {
    disposed.value = true;
});
</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pageSignImport]" data-testid="auth-sign-import-card")
  div(ref="preloaderHost")
</template>
