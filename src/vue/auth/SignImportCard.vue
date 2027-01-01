<script setup>
import {onMounted, ref} from 'vue';
import {putPreloader} from '@components/putPreloader';
import authStyles from '@/pages/authFlow.module.scss';

defineProps({
  step: {type: Object, required: true}
});

const preloaderHost = ref(null);

onMounted(() => {
  if(preloaderHost.value) {
    putPreloader(preloaderHost.value, true);
  }
});
</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pageSignImport]" data-testid="auth-sign-import-card")
  div(ref="preloaderHost")
</template>
