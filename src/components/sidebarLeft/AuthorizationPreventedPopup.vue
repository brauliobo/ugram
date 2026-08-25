<script setup vapor>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {formatAuthorizationOrigin} from '@components/sidebarLeft/newAuthorizationController';
import styles from '@components/sidebarLeft/newAuthorization.module.scss';

const props = defineProps({
  authorization: {type: Object, required: true},
  controller: {type: Object, required: true}
});
const i18n = createI18nAdapter();
const remaining = ref(5);
const ready = ref(false);
let fallback;
let interval;

function startCountdown() {
  if(ready.value) return;
  ready.value = true;
  interval = window.setInterval(() => {
    remaining.value--;
    if(remaining.value <= 0) {
      window.clearInterval(interval);
      interval = undefined;
      props.controller.setLoading(false);
    }
  }, 1000);
}

onMounted(() => {
  fallback = window.setTimeout(startCountdown, 1000);
});
onBeforeUnmount(() => {
  window.clearTimeout(fallback);
  window.clearInterval(interval);
  i18n.dispose?.();
});
</script>

<template lang="pug">
div(:class="styles.prevented" data-testid="authorization-prevented-popup-content")
  header(:class="styles.preventedHeader")
    div(:class="styles.preventedSticker" aria-hidden="true") ✋
    h2(:id="`${controller.getSnapshot().testId}-title`" :class="styles.preventedTitle") {{ i18n.t('UnconfirmedAuthDeniedTitle', [1]) }}
    p(:class="styles.preventedSubtitle") {{ i18n.t('UnconfirmedAuthDeniedMessageSingle', [formatAuthorizationOrigin(authorization)]) }}
  div(:class="styles.warning") {{ i18n.t('UnconfirmedAuthDeniedWarning') }}
  footer(:class="styles.preventedFooter")
    button.btn-primary(type="button" :disabled="!ready" data-testid="authorization-prevented-close" @click="controller.requestClose()")
      | {{ i18n.t('UnconfirmedAuthDeniedButton') }}
      template(v-if="remaining")  ({{ remaining }})
</template>
