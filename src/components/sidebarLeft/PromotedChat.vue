<script setup>
import {getPeerDisplayNameById} from '@helpers/peerDisplayName';
import {onBeforeUnmount, shallowRef} from 'vue';
import backend from '@backend';
import {usePromotion} from '@stores/promo';
import appImManager from '@lib/appImManager';
import {toastNew} from '@components/toast';
import {createI18nAdapter} from '@/vue/adapters';
import SidebarSuggestionBanner from '@/vue/sidebar/SidebarSuggestionBanner.vue';

defineProps({collapsed: Boolean});
const source = usePromotion();
const promotion = shallowRef(source());
const i18n = createI18nAdapter();
onBeforeUnmount(source.subscribe((value) => promotion.value = value));

async function dismiss() {
  try {
    await backend.account.dismissPromotedChat(promotion.value.peerId);
  } catch{
    toastNew({langPackKey: 'Error.AnError'});
  }
}
</script>

<template lang="pug">
SidebarSuggestionBanner(
  v-if="promotion"
  test-id="promoted-chat"
  closable
  :collapsed="collapsed"
  emoji="📢"
  :close-label="i18n.t('Close')"
  :title="getPeerDisplayNameById(promotion.peerId)"
  :subtitle="promotion.message || i18n.t(promotion.proxy ? 'ProxySponsor' : 'PromotedChannel')"
  @activate="appImManager.setPeer({peerId: promotion.peerId})"
  @close="dismiss"
)
</template>
