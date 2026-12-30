<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import CheckCircle from '@/vue/common/display/CheckCircle.vue';
import Row from '@/vue/common/layout/Row.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import {getIconContent} from '@components/icon';
import {hideToast, toastNew} from '@components/toast';
import {wrapLeftDuration} from '@components/wrappers/wrapDuration';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import filterUnique from '@helpers/array/filterUnique';
import {formatFullSentTime} from '@helpers/date';
import anchorCallback from '@helpers/dom/anchorCallback';
import tsNow from '@helpers/tsNow';
import appImManager from '@lib/appImManager';
import {i18n as createI18nNode} from '@lib/langPack';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const selectedKeys = ref([]);
const processing = ref(false);
const now = ref(tsNow(true));
const descriptionRef = ref(null);
const peerTitles = ref({});
let intervalId;

const nextIcon = getIconContent('next');
const boostCircleIcon = getIconContent('boostcircle');
const boostIcon = getIconContent('boost');

const boostEntries = computed(() => {
  const list = props.popupProps.myBoosts?.my_boosts || [];
  return list
    .map((myBoost) => {
      const peerId = getPeerId(myBoost.peer);
      if(peerId === props.popupProps.peerId) return undefined;
      return {
        key: `S${myBoost.slot}_${peerId}`,
        myBoost,
        peerId,
        slot: myBoost.slot,
        expires: myBoost.expires,
        cooldownUntil: myBoost.cooldown_until_date || 0
      };
    })
    .filter(Boolean);
});

const selectedEntries = computed(() => {
  const selectedSet = new Set(selectedKeys.value);
  return boostEntries.value.filter((entry) => selectedSet.has(entry.key));
});

const selectedPeerIds = computed(() => {
  return filterUnique(selectedEntries.value.map((entry) => entry.peerId).reverse());
});

const count = computed(() => selectedKeys.value.length);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function getLeftTime(entry) {
  return Math.max(0, (entry.cooldownUntil || 0) - now.value);
}

function subtitleFor(entry) {
  const left = getLeftTime(entry);
  if(left > 0) {
    return t('BoostingAvailableIn', [wrapLeftDuration(left).textContent]);
  }
  return t('BoostsExpiration', [1, formatFullSentTime(entry.expires, undefined, true).textContent]);
}

function isSelected(key) {
  return selectedKeys.value.includes(key);
}

function toggleEntry(entry) {
  if(getLeftTime(entry) > 0) {
    toastNew({
      langPackKey: 'Boost.Reassign.Wait',
      langPackArguments: [
        createI18nNode('MoreBoosts', [props.popupProps.appConfig?.boosts_per_sent_gift ?? 1]),
        anchorCallback(() => {
          hideToast();
          props.controller.hideWithCallback(() => {
            appImManager.initGifting();
          });
        })
      ]
    });
    return;
  }

  if(isSelected(entry.key)) {
    selectedKeys.value = selectedKeys.value.filter((k) => k !== entry.key);
  } else {
    selectedKeys.value = [...selectedKeys.value, entry.key];
  }
}

async function handleConfirm() {
  if(processing.value || !count.value) return;
  processing.value = true;
  try {
    const slots = selectedEntries.value.map((entry) => entry.slot);
    const uniquePeers = filterUnique(selectedEntries.value.map((entry) => entry.peerId));
    await props.controller.managers.appBoostsManager.applyBoost(props.popupProps.peerId, slots);
    props.controller.hide();
    toastNew({
      langPackKey: 'BoostingReassignedFromPlural',
      langPackArguments: [slots.length, createI18nNode('BoostingFromOtherChannel', [uniquePeers.length])]
    });
  } catch(err) {
    console.error('error replacing boosts', err);
    processing.value = false;
  }
}

async function renderDescription() {
  if(!descriptionRef.value) return;
  const targetTitle = await wrapPeerTitle({peerId: props.popupProps.peerId});
  if(!descriptionRef.value) return;
  descriptionRef.value.replaceChildren(createI18nNode('Boost.Reassign.Description', [
    targetTitle,
    createI18nNode('Boost.GiftPremium', [
      anchorCallback(() => {
        props.controller.hideWithCallback(() => {
          appImManager.initGifting();
        });
      })
    ]),
    createI18nNode('Boost.Additional', [props.popupProps.appConfig?.boosts_per_sent_gift ?? 1])
  ]));
}

async function loadPeerTitles() {
  const uniqueIds = filterUnique(boostEntries.value.map((entry) => entry.peerId));
  const resolved = await Promise.all(uniqueIds.map(async(peerId) => {
    const el = await wrapPeerTitle({peerId, plainText: true}).catch(() => String(peerId));
    return [peerId, typeof el === 'string' ? el : (el?.textContent || String(peerId))];
  }));
  peerTitles.value = Object.fromEntries(resolved);
}

onMounted(() => {
  i18n.subscribe(() => {
    languageVersion.value++;
    void renderDescription();
  }, lifecycle);
  void renderDescription();
  void loadPeerTitles();
  if(boostEntries.value.some((entry) => getLeftTime(entry) > 0)) {
    intervalId = window.setInterval(() => {
      now.value = tsNow(true);
      if(!boostEntries.value.some((entry) => getLeftTime(entry) > 0)) {
        window.clearInterval(intervalId);
        intervalId = undefined;
      }
    }, 1000);
  }
});

onBeforeUnmount(() => {
  if(intervalId !== undefined) window.clearInterval(intervalId);
  lifecycle.dispose();
});
</script>

<template lang="pug">
.popup-boost-content(data-testid="reassign-boost-popup-content")
  .popup-boost-avatars(:class="{'has-left': selectedPeerIds.length > 0}")
    .popup-boost-avatars-left
      .popup-boost-avatars-avatar-container(
        v-for="(sourcePeerId, idx) in selectedPeerIds"
        :key="sourcePeerId"
        :style="{'--offset': `${(selectedPeerIds.length - idx - 1) * -26}px`}"
      )
        SessionAvatar.popup-boost-avatars-avatar(
          :middleware="props.controller.middleware"
          :peer-id="sourcePeerId"
          :size="60"
        )
        span.tgico.popup-boost-avatars-avatar-icon(
          :class="{'is-visible': idx === selectedPeerIds.length - 1}"
          aria-hidden="true"
        ) {{ boostCircleIcon }}
    span.tgico.popup-boost-avatars-arrow(aria-hidden="true") {{ nextIcon }}
    .popup-boost-avatars-right
      SessionAvatar.popup-boost-avatars-avatar(
        :middleware="props.controller.middleware"
        :peer-id="props.popupProps.peerId"
        :size="60"
      )
  .popup-boost-title {{ t('Boost.Replace') }}
  p.popup-description(ref="descriptionRef")
  .popup-body.reassign-boost-list
    SectionHeader(variant="muted" :title="t('BoostingRemoveBoostFrom')")
    Row(
      v-for="entry in boostEntries"
      :key="entry.key"
      clickable
      single-line
      :selected="isSelected(entry.key)"
      :title="peerTitles[entry.peerId] || String(entry.peerId)"
      :subtitle="subtitleFor(entry)"
      :test-id="`reassign-boost-row-${entry.slot}`"
      :class="{'is-unavailable': getLeftTime(entry) > 0}"
      @click="toggleEntry(entry)"
    )
      template(#leading="")
        SessionAvatar(
          :middleware="props.controller.middleware"
          :peer-id="entry.peerId"
          :size="42"
        )
      template(#trailing="")
        CheckCircle(:checked="isSelected(entry.key)" :disabled="getLeftTime(entry) > 0" size="md")
  footer.popup-footer
    button.btn-primary.btn-color-primary.popup-boosts-button(
      type="button"
      :disabled="processing || !count"
      data-testid="reassign-boost-confirm"
      @click="handleConfirm"
    )
      span.popup-boosts-button-text {{ t('Boost.Reassign', [count || 1]) }}
      span.popup-boosts-badge.popup-boosts-button-badge(:class="{hide: !count}")
        span.tgico.popup-boosts-badge-icon(aria-hidden="true") {{ boostIcon }}
        | {{ count }}
</template>

<style scoped>
.popup-boost-content {
  display: flex;
  flex-direction: column;
  padding: var(--ds-space-4, var(--ds-space-4)) 0 0;
}

.reassign-boost-list {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-1);
  max-height: var(--ds-size-320);
  overflow-y: auto;
  padding: var(--ds-space-2) var(--ds-space-3);
}

.is-unavailable {
  opacity: var(--ds-opacity-disabled);
}
</style>
