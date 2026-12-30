<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import ripple from '@components/ripple';
import {MAX_ACCOUNTS_FREE, MAX_ACCOUNTS_PREMIUM} from '@lib/accounts/constants';
import {i18n_} from '@lib/langPack';

const props = defineProps({
  onCancel: {type: Function, default: undefined},
  onSubmit: {type: Function, default: undefined}
});

const PIN_IMAGE_SRC = 'assets/img/accounts-limit-pin-shape.svg';

const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const descriptionHost = ref();
const cancelButtonRef = ref();
const submitButtonRef = ref();
const rippleCleanups = [];

const limitFreeLabel = computed(() => {
  languageVersion.value;
  return i18n.t('LimitFree');
});
const limitPremiumLabel = computed(() => {
  languageVersion.value;
  return i18n.t('LimitPremium');
});
const cancelLabel = computed(() => {
  languageVersion.value;
  return i18n.t('Cancel');
});
const increaseLimitLabel = computed(() => {
  languageVersion.value;
  return i18n.t('IncreaseLimit');
});

function renderDescription() {
  if(!descriptionHost.value) return;
  descriptionHost.value.replaceChildren(i18n_({key: 'MultiAccount.AccountsLimitDescription'}));
}

function handleCancel() {
  props.onCancel?.();
}

function handleSubmit() {
  props.onSubmit?.();
}

i18n.subscribe(() => {
  languageVersion.value++;
  renderDescription();
}, lifecycle);

onMounted(() => {
  renderDescription();
  [cancelButtonRef.value, submitButtonRef.value].forEach((button) => {
    if(!button) return;
    const handle = ripple(button);
    if(handle?.dispose) rippleCleanups.push(handle.dispose);
  });
});

onBeforeUnmount(() => {
  rippleCleanups.splice(0).forEach((dispose) => dispose());
  lifecycle.dispose();
});
</script>

<template lang="pug">
.accounts-limit(data-testid="accounts-limit-popup-content")
  .accounts-limit__pin-container
    img.accounts-limit__pin-image(:src="PIN_IMAGE_SRC" alt="")
    span.tgico.accounts-limit__pin-icon(aria-hidden="true") {{ getIconContent('person') }}
    span.accounts-limit__pin-count {{ MAX_ACCOUNTS_FREE }}
  .accounts-limit__bar
    .accounts-limit__bar-left {{ limitFreeLabel }}
    .accounts-limit__bar-right
      span {{ limitPremiumLabel }}
      span {{ MAX_ACCOUNTS_PREMIUM }}
  .accounts-limit__description(ref="descriptionHost")
  .accounts-limit__actions
    button.popup-button.btn.primary(
      ref="cancelButtonRef"
      type="button"
      data-testid="accounts-limit-cancel"
      @click="handleCancel"
    ) {{ cancelLabel }}
    button.popup-button.btn.primary(
      ref="submitButtonRef"
      type="button"
      data-testid="accounts-limit-submit"
      @click="handleSubmit"
    )
      span {{ increaseLimitLabel }}
      svg(width="24" height="18" viewBox="0 0 24 18" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true")
        g(clip-path="url(#clip0_6002_2313)")
          path(d="M0 6.4C0 4.15979 0 3.03968 0.435974 2.18404C0.819467 1.43139 1.43139 0.819467 2.18404 0.435974C3.03968 0 4.15979 0 6.4 0H17.6C19.8402 0 20.9603 0 21.816 0.435974C22.5686 0.819467 23.1805 1.43139 23.564 2.18404C24 3.03968 24 4.15979 24 6.4V11.6C24 13.8402 24 14.9603 23.564 15.816C23.1805 16.5686 22.5686 17.1805 21.816 17.564C20.9603 18 19.8402 18 17.6 18H6.4C4.15979 18 3.03968 18 2.18404 17.564C1.43139 17.1805 0.819467 16.5686 0.435974 15.816C0 14.9603 0 13.8402 0 11.6V6.4Z" fill="currentColor")
          path(fill-rule="evenodd" clip-rule="evenodd" d="M16.165 12.1651H15.5C15.0388 12.1651 14.665 12.539 14.665 13.0001C14.665 13.4613 15.0388 13.8351 15.5 13.8351H17H18.5C18.9612 13.8351 19.335 13.4613 19.335 13.0001C19.335 12.539 18.9612 12.1651 18.5 12.1651H17.835V4.50011C17.835 4.09058 17.538 3.7415 17.1338 3.6759C16.7295 3.6103 16.3374 3.84755 16.2079 4.23606L16.1551 4.39442C15.902 5.15375 15.4755 5.84371 14.9096 6.40968C14.5835 6.73577 14.5835 7.26446 14.9096 7.59055C15.2357 7.91664 15.7643 7.91664 16.0904 7.59055C16.1155 7.56549 16.1404 7.54024 16.165 7.51481V12.1651ZM8 12.8351C7.53884 12.8351 7.165 12.4613 7.165 12.0001V9.83511H5C4.53884 9.83511 4.165 9.46127 4.165 9.00011C4.165 8.53896 4.53884 8.16511 5 8.16511H7.165V6.00011C7.165 5.53896 7.53884 5.16511 8 5.16511C8.46116 5.16511 8.835 5.53896 8.835 6.00011V8.16511H11C11.4612 8.16511 11.835 8.53896 11.835 9.00011C11.835 9.46127 11.4612 9.83511 11 9.83511H8.835V12.0001C8.835 12.4613 8.46116 12.8351 8 12.8351Z" fill="var(--surface-color)")
        defs
          clipPath#clip0_6002_2313
            rect(width="24" height="18" fill="var(--surface-color)")
</template>

<style lang="scss">
.accounts-limit-popup {
  .popup-header {
    margin-bottom: 0px;
  }
  .popup-title {
    padding: 0 var(--ds-space-3);
    line-height: var(--ds-leading-display);
  }
  .popup-container {
    padding: var(--ds-space-3);
    max-width: var(--ds-size-360);
    border-radius: var(--ds-radius-xl);
  }

  .popup-body {
    padding-top: var(--ds-space-3);
  }
}

.accounts-limit {
  &__pin-container {
    position: relative;
    display: flex;
    margin: 0 auto;
    width: min-content;
    margin-bottom: var(--ds-space-2);

    transform-origin: var(--ds-pct-50) 100%;

    animation: accounts-limit-pin-animation var(--ds-duration-long) forwards linear;
  }

  &__pin-icon {
    position: absolute;
    top: var(--ds-space-1-5);
    left: var(--ds-space-3);
    font-size: var(--ds-text-2xl);
    color: var(--ds-color-white);
  }
  &__pin-count {
    position: absolute;
    top: var(--ds-space-1-5);
    right: var(--ds-space-3);
    font-size: var(--ds-text-xl);
    line-height: var(--ds-leading-relaxed);
    color: var(--ds-color-white);
    font-weight: var(--ds-weight-medium);
    opacity: 0;
    transform: translateY(100%);
    animation: accounts-limit-pin-count-animation var(--ds-duration-fast) forwards var(--ds-duration-xl);
  }

  &__bar {
    display: flex;
    height: var(--ds-space-8);
    margin: 0 var(--ds-space-1);
    margin-bottom: var(--ds-space-2);

    font-size: var(--ds-text-xl);
    line-height: var(--ds-leading-relaxed);
    font-weight: var(--ds-weight-medium);

    --radius: var(--ds-radius-md-lg);
  }

  &__bar-left {
    flex: 1;
    padding: var(--ds-space-1-5) var(--ds-space-3);
    background-color: var(--limit-line-empty-background);
    border-top-left-radius: var(--radius);
    border-bottom-left-radius: var(--radius);
  }

  &__bar-right {
    flex: 1;
    padding: var(--ds-space-1-5) var(--ds-space-3);
    color: var(--ds-color-white);
    background: linear-gradient(84.4deg, var(--ds-premium-blue) calc(var(--ds-pct-4-85) * -1), var(--ds-premium-violet) var(--ds-pct-51-72), var(--ds-premium-pink) var(--ds-pct-110-7));
    border-top-right-radius: var(--radius);
    border-bottom-right-radius: var(--radius);

    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  &__description {
    padding: var(--ds-space-4) var(--ds-space-3);

    b {
      font-weight: var(--ds-weight-bold);
    }
  }

  &__actions {
    display: flex;
    gap: var(--ds-space-2-5);
    justify-content: flex-end;
    padding: var(--ds-space-1) var(--ds-space-2);

    .popup-button {
      display: flex;
      align-items: center;
      gap: var(--ds-space-1-5);
      margin-inline-end: 0 !important;
    }
  }
}

@keyframes accounts-limit-pin-animation {
  0% {
    transform: translateX(calc(var(--ds-size-160) * -1)) rotate(-16deg);
    opacity: var(--ds-opacity-half);
  }

  30% {
    transform: translateX(0px) rotate(-16deg);
    opacity: 1;
  }

  50% {
    transform: translateX(0px) rotate(12deg);
  }

  75% {
    transform: rotate(-2deg);
  }

  100% {
    transform: rotate(0deg);
  }
}

@keyframes accounts-limit-pin-count-animation {
  0% {
    opacity: 0;
    transform: translateY(100%);
  }
  100% {
    opacity: 1;
    transform: translateY(0%);
  }
}
</style>
