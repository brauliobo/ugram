<script setup>
import backend from '@backend';
import {AuthStateKind} from '@backend/model';
import useAppState from '@/vue/composables/useAppState';

const props = defineProps({
  appStateAdapter: {type: Object, required: true}
});
const {snapshot} = useAppState(props.appStateAdapter);

function signIn() {
  props.appStateAdapter.set('authState', backend.model.auth.createState(AuthStateKind.SIGNED_IN));
}
</script>

<template lang="pug">
section(data-testid="app-state-contract-harness")
  output(data-testid="app-state-auth") {{ snapshot.authState?._ }}
  output(data-testid="app-state-passcode") {{ snapshot.settings?.passcode?.enabled ? 'enabled' : 'disabled' }}
  button(type="button" data-testid="app-state-sign-in" @click="signIn") Sign in
</template>
