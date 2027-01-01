<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter, toPlainText} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import {formatDaysDuration, formatFullSentTime} from '@helpers/date';
import backend from '@backend';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const error = ref();
const languageVersion = ref(0);
const loading = computed(() => props.popupProps.loading);
const checkedGiftCode = computed(() => props.popupProps.checkedGiftCode);
const codeDetails = computed(() => backend.model.gift.checkedCodeDetails(checkedGiftCode.value));
const isUsed = computed(() => !!codeDetails.value?.usedAt);
const inChat = computed(() => !!props.popupProps.isInChat);
const fromId = computed(() => codeDetails.value?.fromPeerId ? String(codeDetails.value.fromPeerId) : '');
const toId = computed(() => codeDetails.value?.toPeerId ? String(codeDetails.value.toPeerId) : '');
const url = computed(() => inChat.value && !isUsed.value ? '' : `https://t.me/giftcode/${props.popupProps.slug}`);
const title = computed(() => {
  languageVersion.value;
  return i18n.t(isUsed.value ? 'BoostingUsedGiftLink' : 'BoostingGiftLink');
});
const subtitle = computed(() => {
  languageVersion.value;
  if(isUsed.value) return i18n.t('BoostingLinkUsed');
  if(toId.value) return i18n.t('BoostingLinkAllowsToUser', [toId.value]);
  return i18n.t('BoostingLinkAllowsAnyone');
});
const actionLabel = computed(() => {
  languageVersion.value;
  return !inChat.value && !isUsed.value ? i18n.t('BoostingUseLink') : i18n.t('OK');
});
const displayError = computed(() => error.value || props.popupProps.error);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

async function apply() {
  error.value = undefined;
  try {
    if(!inChat.value && !isUsed.value) await props.popupProps.onApply?.();
    else props.controller.requestClose();
  } catch(reason) {
    error.value = reason?.message || String(reason);
  }
}

async function share() {
  if(!url.value) {
    error.value = t('BoostingOnlyRecipientCode');
    return;
  }
  await props.popupProps.onShare?.(url.value);
  props.controller.requestClose();
}

onBeforeUnmount(() => props.popupProps.onDispose?.());
</script>

<template lang="pug">
div.popup-gift-link-wrapper(data-testid="gift-link-popup")
  div.popup-gift-link-header
    img.popup-gift-link-image(:src="'assets/img/premium-star.png'" alt="")
    h2.popup-gift-link-title {{ title }}
    p.popup-gift-link-subtitle {{ subtitle }}
  Button.invite-link-container(variant="secondary" full-width icon="link" :disabled="!url || loading" @click="share") {{ url || t('BoostingLinkNotActivated') }}
  dl.popup-gift-link-table
    div.popup-gift-link-row
      dt {{ t('BoostingFrom') }}
      dd {{ fromId }}
    div.popup-gift-link-row
      dt {{ t('BoostingTo') }}
      dd {{ toId || t('BoostingNoRecipient') }}
    div.popup-gift-link-row
      dt {{ t('BoostingGift') }}
      dd {{ t('BoostingTelegramPremiumFor', [toPlainText(formatDaysDuration(checkedGiftCode?.days || 0))]) }}
    div.popup-gift-link-row
      dt {{ t('BoostingDate') }}
      dd {{ checkedGiftCode?.date ? toPlainText(formatFullSentTime(checkedGiftCode.date, undefined, true)) : '' }}
  p.popup-gift-link-share(v-if="!inChat || !isUsed")
    Button(variant="ghost" size="sm" @click="share") {{ isUsed ? t('BoostingUsedLinkDate', [toPlainText(formatFullSentTime(codeDetails.usedAt, undefined, true))]) : t(toId ? 'Giveaway.SendLinkToFriend' : 'Giveaway.SendLinkToAnyone', ['']) }}
  p.popup-gift-link-error(v-if="displayError" role="alert") {{ displayError }}
  div.popup-gift-link-footer
    Button.popup-close(variant="subtle" size="md" icon="close" icon-only :aria-label="t('Close')" @click="props.controller.requestClose()")
    Button(variant="primary" :disabled="loading" @click="apply") {{ actionLabel }}
</template>

<style lang="scss">
.popup-gift-link {
  --link-color: var(--primary-color);
  word-break: break-word;

  &-header {
    text-align: center;
    margin: var(--ds-space-6) 0 var(--ds-space-4);
  }

  &-image {
    width: var(--ds-size-120);
    height: var(--ds-size-120);
  }

  &-title {
    font-weight: var(--font-weight-bold);
    font-size: var(--type-heading-size);
    margin-bottom: var(--ds-space-1);
  }

  &-wrapper {
    padding: 0 var(--ds-space-4);
  }

  &-share {
    text-align: center;
  }

  &-table {
    margin: var(--ds-space-4) 0;
  }

  .invite-link-container {
    padding: 0;
  }
}
</style>
