<script setup vapor>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import {createVerificationIframe} from './paymentVerification';
import styles from './paymentVerificationPopup.module.scss';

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

const closeIcon = getIconContent('close');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="payment-verification-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" aria-label="Close" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
  div(:class="styles.frame" ref="iframeHost")
</template>
