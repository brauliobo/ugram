<script setup vapor>
import useAppState from '@/vue/composables/useAppState';

const props = defineProps({
  appStateAdapter: {type: Object, required: true}
});
const {snapshot} = useAppState(props.appStateAdapter);
</script>

<template lang="pug">
section(data-testid="app-state-contract-harness")
  output(data-testid="app-state-auth") {{ snapshot.authState?._ }}
  output(data-testid="app-state-passcode") {{ snapshot.settings?.passcode?.enabled ? 'enabled' : 'disabled' }}
  button(type="button" data-testid="app-state-sign-in" @click="appStateAdapter.set('authState', {_: 'authStateSignedIn'})") Sign in
</template>
