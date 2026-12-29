<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter, toPlainText} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import {formatDaysDuration, formatFullSentTime} from '@helpers/date';
import getPeerId from '@appManagers/utils/peers/getPeerId';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const error = ref();
const languageVersion = ref(0);
const loading = computed(() => props.popupProps.loading);
const checkedGiftCode = computed(() => props.popupProps.checkedGiftCode);
const isUsed = computed(() => !!checkedGiftCode.value?.used_date);
const inChat = computed(() => !!props.popupProps.isInChat);
const fromId = computed(() => checkedGiftCode.value?.from_id ? String(getPeerId(checkedGiftCode.value.from_id)) : '');
const toId = computed(() => checkedGiftCode.value?.to_id ? String(getPeerId(checkedGiftCode.value.to_id)) : '');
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
const closeIcon = getIconContent('close');
const linkIcon = getIconContent('link');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

async function apply() {
  error.value = undefined;
  try {
    if(!inChat.value && !isUsed.value) await props.controller.applyGiftCode();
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
  await props.controller.shareGiftLink(url.value);
  props.controller.requestClose();
}

onBeforeUnmount(() => props.controller.dispose?.());
</script>

<template lang="pug">
div.popup-gift-link-wrapper(data-testid="gift-link-popup")
  div.popup-gift-link-header
    img.popup-gift-link-image(:src="'assets/img/premium-star.png'" alt="")
    h2.popup-gift-link-title {{ title }}
    p.popup-gift-link-subtitle {{ subtitle }}
  button.invite-link-container(type="button" :disabled="!url || loading" @click="share")
    span.tgico(aria-hidden="true") {{ linkIcon }}
    span {{ url || t('BoostingLinkNotActivated') }}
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
    button(type="button" @click="share") {{ isUsed ? t('BoostingUsedLinkDate', [toPlainText(formatFullSentTime(checkedGiftCode.used_date, undefined, true))]) : t(toId ? 'Giveaway.SendLinkToFriend' : 'Giveaway.SendLinkToAnyone') }}
  p.popup-gift-link-error(v-if="displayError" role="alert") {{ displayError }}
  div.popup-gift-link-footer
    button.btn-icon.popup-close(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
    button.btn-primary(type="button" :disabled="loading" @click="apply") {{ actionLabel }}
</template>
