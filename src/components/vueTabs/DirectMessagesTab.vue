<script setup>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import Icon from '@components/icon';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import Row from '@/vue/common/layout/Row.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import Switch from '@/vue/common/inputs/Switch.vue';
import Range from '@/vue/common/inputs/Range.vue';
import {calculateStarsCommissionAndWithdrawalPrice, getStarsRangeState, totalStars, totalUnits, unitsToStars} from '@components/vueTabs/privacyMessagesModel';
import {createDirectMessagesDraft, directMessagesDraftHasChanges, getDirectMessagesSaveValues} from '@components/vueTabs/directMessagesModel';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useObservableSnapshot from '@/vue/composables/useObservableSnapshot';
import {limitsSource} from '@stores/sessionConfig';
import backend from '@backend';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  limits: {type: Object, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const limitsSnapshot = useObservableSnapshot(limitsSource);
const fetchedLimits = ref(undefined);
const limits = computed(() => props.limits || fetchedLimits.value || limitsSnapshot.value);
const languageVersion = ref(0);
const isReady = ref(false);
const isSaving = ref(false);
const enabled = ref(false);
const stars = ref(0);
const initial = ref({enabled: false, stars: 0});
let saveButton;

const hasChanges = computed(() => directMessagesDraftHasChanges(initial.value, {
  enabled: enabled.value,
  stars: stars.value
}));
const starsRange = computed(() => getStarsRangeState(stars.value, true));
const price = computed(() => calculateStarsCommissionAndWithdrawalPrice(stars.value, limits.value));

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

async function loadSettings() {
  const linkedMonoforumPeerId = backend.model.peer.linkedMonoforumPeerId(props.payload.chat);
  const linkedChat = linkedMonoforumPeerId ?
    await Promise.resolve(backend.chats.getChat(linkedMonoforumPeerId.toChatId())) :
    undefined;
  if(lifecycle.disposed) return;
  const draft = createDirectMessagesDraft(linkedChat);
  initial.value = draft;
  enabled.value = draft.enabled;
  stars.value = draft.stars;
  isReady.value = true;
}

async function saveSettings() {
  if(!isReady.value || !hasChanges.value || isSaving.value) return;
  isSaving.value = true;
  try {
    const values = getDirectMessagesSaveValues({enabled: enabled.value, stars: stars.value});
    await backend.payments.setChannelMessagePrice({peerId: props.payload.chat.id.toPeerId(true), stars: values.stars, directMessagesEnabled: values.enabled});
    initial.value = {enabled: enabled.value, stars: stars.value};
    props.tab.close();
  } finally {
    isSaving.value = false;
  }
}

async function confirmClose() {
  if(!hasChanges.value) return;
  const saveButtonOptions = {langKey: 'Save'};
  try {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    await confirmationPopup({
      titleLangKey: 'UnsavedChanges',
      descriptionLangKey: 'UnsavedChangesDescription.Channel',
      button: saveButtonOptions,
      buttons: [saveButtonOptions, {isCancel: true, langKey: 'Discard'}],
      rejectWithReason: true
    });
  } catch(reason) {
    if(reason === 'closed') throw new Error();
    return;
  }
  await saveSettings();
  return true;
}

function setStarsUnits(units) {
  stars.value = Math.round(unitsToStars(Number(units)));
}

function onSwitchChange(nextValue, event) {
  event?.stopPropagation?.();
  enabled.value = nextValue;
}

function updateSaveButton() {
  if(!saveButton) return;
  saveButton.classList.toggle('hide', !hasChanges.value);
  saveButton.disabled = isSaving.value;
  saveButton.setAttribute('aria-label', t('Save'));
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);
watch([hasChanges, isSaving, languageVersion], updateSaveButton, {immediate: true});

onMounted(() => {
  props.tab.container.id = 'channel-direct-messages-container';
  saveButton = document.createElement('button');
  saveButton.type = 'button';
  saveButton.className = 'btn-icon blue';
  saveButton.dataset.testid = 'direct-messages-save';
  saveButton.append(Icon('check'));
  saveButton.addEventListener('click', () => void saveSettings());
  props.tab.header.append(saveButton);
  props.tab.setConfirmationGuard(confirmClose);
  updateSaveButton();
  if(!props.limits) {
    void backend.session.getLimits().then((nextLimits) => {
      if(!lifecycle.disposed) fetchedLimits.value = nextLimits;
    });
  }
  void loadSettings();
});

onBeforeUnmount(() => {
  props.tab.setConfirmationGuard();
  saveButton?.remove();
  lifecycle.dispose();
});
</script>

<template lang="pug">
Stack.direct-messages-tab(gap="sm" data-testid="direct-messages-tab" :aria-busy="!isReady")
  template(v-if="isReady")
    Section(
      variant="card"
      :caption="t('ChannelDirectMessages.Settings.SwitchLabelCaption')"
      data-testid="direct-messages-toggle-section"
    )
      Row(
        clickable
        :title="t('ChannelDirectMessages.Settings.SwitchLabel')"
        test-id="direct-messages-toggle"
        @click="enabled = !enabled"
      )
        template(#trailing)
          Switch(
            :checked="enabled"
            :aria-label="t('ChannelDirectMessages.Settings.SwitchLabel')"
            @change="onSwitchChange"
          )

    Transition(name="fade")
      Section.overflow-hidden(
        v-if="enabled"
        :title="t('PaidMessages.SetPrice')"
        :caption="t('PaidMessages.SetPriceChannelDescription', [price.commissionPercents, price.willReceiveDollars])"
        variant="card"
        gap="md"
        data-testid="direct-messages-price-section"
      )
        Stack.stars-range(gap="sm")
          Stack.stars-range-row(direction="row" align="center" justify="between")
            span.stars-range-limit 0
            span.stars-range-value(data-testid="direct-messages-stars-value") {{ t('Stars', [numberThousandSplitterForStars(String(stars))]) }}
            span.stars-range-limit.is-last {{ numberThousandSplitterForStars(String(totalStars)) }}
          Range(
            :model-value="starsRange.units"
            :min="0"
            :max="totalUnits"
            :step="1"
            input-test-id="direct-messages-stars-input"
            :aria-label="t('PaidMessages.SetPrice')"
            @input="setStarsUnits"
          )
</template>

<style scoped>
.stars-range {
  padding: var(--ds-space-2) 0;
}

.stars-range-row {
  font-size: var(--ds-text-md);
}

.stars-range-limit {
  flex: 1;
  color: var(--secondary-text-color);
}

.stars-range-limit.is-last {
  text-align: end;
}

.stars-range-value {
  color: var(--primary-color);
  font-weight: var(--ds-weight-medium);
}
</style>
