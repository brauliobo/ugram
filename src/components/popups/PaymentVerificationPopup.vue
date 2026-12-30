<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createVerificationIframe} from './paymentVerification';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Stack from '@/vue/common/layout/Stack.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const iframeHost = ref();
let webView;

function handleOpenLink(event) {
  props.popupProps.onComplete?.(event);
}

onMounted(() => {
  webView = createVerificationIframe({url: props.popupProps.url});
  webView.addEventListener('web_app_open_tg_link', handleOpenLink);
  iframeHost.value.append(webView.iframe);
  webView.onMount();
});

onBeforeUnmount(() => webView?.destroy());
</script>

<template lang="pug">
PopupLayout.payment-verification-popup(:scrollable="false" gap="xs" data-testid="payment-verification-popup-content")
  template(#header="")
    Stack.payment-verification-header(direction="row" align="center" justify="start")
      button.btn-icon.payment-verification-close(type="button" aria-label="Close" @click="props.controller.requestClose()")
        Icon(name="close" size="lg")
  .payment-verification-frame(ref="iframeHost")
</template>

<style scoped>
.payment-verification-popup {
  width: min(var(--ds-size-512), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  height: min(var(--ds-size-640), calc(100vh - var(--ds-space-8)));
  overflow: hidden;
}

.payment-verification-header {
  min-height: var(--ds-space-14);
  padding: var(--ds-space-2);
}

.payment-verification-close {
  width: var(--ds-space-10);
  height: var(--ds-space-10);
}

.payment-verification-frame {
  flex: 1;
  min-height: 0;
}

.payment-verification-frame :deep(iframe) {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}
</style>
