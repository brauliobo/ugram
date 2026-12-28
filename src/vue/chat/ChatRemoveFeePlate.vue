<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {i18n} from '@lib/langPack';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import Icon from '@components/icon';
import PeerTitle from '@components/peerTitle';
import ripple from '@components/ripple';

const props = defineProps({
  controller: {type: Object, required: true},
  onRemoveFee: {type: Function, required: true}
});

const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const snapshot = ref(props.controller.getSnapshot());
const noticeSlot = ref();
const primaryButton = ref();

const removeFeeLabel = computed(() => {
  languageVersion.value;
  return i18nAdapter.t('PaidMessages.RemoveFee');
});

function syncNotice() {
  const slot = noticeSlot.value;
  const args = snapshot.value.args;
  if(!slot) return;
  if(!args) {
    slot.replaceChildren();
    return;
  }
  const peerTitle = new PeerTitle();
  peerTitle.update({peerId: args.monoforumThreadId || args.peerId, onlyFirstName: true, limitSymbols: 20});
  const inlineStars = document.createElement('span');
  inlineStars.append(Icon('star', 'inline-icon', 'inline-icon-left'), numberThousandSplitterForStars(+args.starsCharged));
  const text = i18n('PaidMessages.UserPaysForMessagesNotice', [peerTitle.element, inlineStars]);
  slot.replaceChildren(text);
}

function syncRipple() {
  if(primaryButton.value) {
    ripple(primaryButton.value);
  }
}

const unsubscribe = props.controller.subscribe((next) => {
  snapshot.value = next;
});
i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);

onMounted(() => {
  syncNotice();
  syncRipple();
});

watch(() => snapshot.value.args, () => {
  syncNotice();
  syncRipple();
}, {flush: 'post'});

onBeforeUnmount(() => {
  unsubscribe();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.pinned-remove-fee-content
  template(v-if="snapshot.args")
    span.pinned-remove-fee-text.text-overflow-no-wrap(ref="noticeSlot")
    button.btn-primary.btn-transparent.pinned-container-primary-button.pinned-remove-fee-primary-button(
      ref="primaryButton"
      type="button"
      @click="onRemoveFee"
    ) {{ removeFeeLabel }}
</template>
