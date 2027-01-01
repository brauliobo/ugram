<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {formatAuthorizationOrigin} from '@components/sidebarLeft/newAuthorizationController';
import Button from '@/vue/common/buttons/Button.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';

const props = defineProps({
  popupProps: {type: Object, required: true},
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
PopupLayout.auth-prevented(
  :scrollable="false"
  centered
  gap="lg"
  data-testid="authorization-prevented-popup-content"
)
  template(#header)
    Stack.auth-prevented__header(direction="column" align="center" gap="xs")
      .auth-prevented__sticker(aria-hidden="true") ✋
      h2.auth-prevented__title(:id="`${controller.getSnapshot().testId}-title`") {{ i18n.t('UnconfirmedAuthDeniedTitle', [1]) }}
      p.auth-prevented__subtitle {{ i18n.t('UnconfirmedAuthDeniedMessageSingle', [formatAuthorizationOrigin(popupProps.authorization)]) }}
  Section.auth-prevented__warning(variant="subtle" :padded="true") {{ i18n.t('UnconfirmedAuthDeniedWarning') }}
  template(#footer)
    Button.auth-prevented__close(
      variant="primary"
      :disabled="!ready"
      test-id="authorization-prevented-close"
      @click="controller.requestClose()"
    )
      | {{ i18n.t('UnconfirmedAuthDeniedButton') }}
      template(v-if="remaining")  ({{ remaining }})
</template>

<style scoped>
.auth-prevented {
  padding: var(--ds-space-4);
}

.auth-prevented__header {
  text-align: center;
}

.auth-prevented__sticker {
  margin: var(--ds-space-2) 0;
  font-size: var(--ds-text-5xl);
  line-height: var(--ds-leading-none);
}

.auth-prevented__title {
  margin: 0;
  color: var(--primary-text-color);
  font-size: var(--type-heading-size);
  line-height: var(--type-heading-leading);
}

.auth-prevented__subtitle {
  margin: var(--ds-space-1) 0 0;
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
  text-align: center;
}

.auth-prevented__warning {
  width: 100%;
  background-color: var(--light-danger-color);
  color: var(--danger-color);
  font-size: var(--type-caption-size);
  line-height: var(--type-caption-leading);
}

.auth-prevented__close {
  min-width: var(--ds-size-128);
}
</style>
