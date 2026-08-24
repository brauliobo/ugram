<script setup lang="ts">
import {onMounted, onUnmounted, ref} from 'vue';

import {STATE_INIT} from '@config/state';
import {putPreloader} from '@components/putPreloader';
import {createManagerAccess} from '@/vue/adapters/managers';
import type {CardSpec} from '@/pages/authFlow';

import authStyles from '@/pages/authFlow.module.scss';

type Spec = Extract<CardSpec, {name: 'signImport'}>;

const props = defineProps<{spec: Spec}>();

const emit = defineEmits<{
  navigate: [spec: CardSpec],
  'to-im': []
}>();

const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const appStateManager = managerAccess.get('appStateManager');
const preloaderHost = ref<HTMLDivElement | null>(null);
const disposed = ref(false);

function navigateToDefaultState() {
  if(STATE_INIT.authState._ === 'authStateSignQr') {
    emit('navigate', {name: 'signQR'});
  } else {
    emit('navigate', {name: 'signIn'});
  }
}

async function importWebToken() {
  const {dcId, token, tgAddr} = props.spec.payload;

  try {
    const authorization = await accountManager.importWebTokenAuthorization({dcId, token});
    if(disposed.value) return;

    if(authorization._ === 'auth.authorization') {
      emit('to-im');
    } else {
      navigateToDefaultState();
    }
  } catch(err) {
    if(disposed.value) return;

    if((err as ApiError).type === 'SESSION_PASSWORD_NEEDED') {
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

  void appStateManager.pushToState('authState', {
    _: 'authStateSignImport',
    data
  });

  if(preloaderHost.value) putPreloader(preloaderHost.value, true);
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
