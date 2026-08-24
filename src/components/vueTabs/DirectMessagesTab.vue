<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import type {Chat} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import type Scrollable from '@components/scrollable';
import type ListenerSetter from '@helpers/listenerSetter';
import Icon from '@components/icon';
import type {ConfirmationPopupRejectReason} from '@components/confirmationPopup';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import staticSwitchStyles from '@components/staticSwitch.module.scss';
import styles from '@components/sidebarLeft/tabs/privacy/messages/starsRangeInput.module.scss';
import {
  calculateStarsCommissionAndWithdrawalPrice,
  getStarsRangeState,
  totalStars,
  totalUnits,
  unitsToStars
} from '@components/vueTabs/privacyMessagesModel';
import {
  createDirectMessagesDraft,
  directMessagesDraftHasChanges,
  getDirectMessagesSaveValues,
  type DirectMessagesDraft
} from '@components/vueTabs/directMessagesModel';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';

export type DirectMessagesTabBridge = {
  header: HTMLElement,
  close: () => boolean,
  setConfirmationGuard: (guard?: () => void | boolean | Promise<unknown>) => void,
  container: HTMLElement,
  content: HTMLElement,
  title: HTMLElement,
  listenerSetter: ListenerSetter,
  scrollable: Scrollable
};

type DirectMessagesManagers = {
  appChatsManager: {
    getChat: (chatId: ChatId) => MaybePromise<Chat>,
    updateChannelPaidMessagesPrice: (chatId: ChatId, stars: number, enabled: boolean) => MaybePromise<unknown>
  }
};

const props = defineProps<{
  tab: DirectMessagesTabBridge,
  payload: {chat: Chat.channel},
  managers?: DirectMessagesManagers,
  appConfig?: Partial<MTAppConfig>
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const manager = props.managers?.appChatsManager || createManagerAccess().get('appChatsManager');
const appConfig = ref<Partial<MTAppConfig>>(props.appConfig || {});
const languageVersion = ref(0);
const isReady = ref(false);
const isSaving = ref(false);
const enabled = ref(false);
const stars = ref(0);
const initial = ref<DirectMessagesDraft>({enabled: false, stars: 0});
let saveButton: HTMLButtonElement;

const hasChanges = computed(() => directMessagesDraftHasChanges(initial.value, {
  enabled: enabled.value,
  stars: stars.value
}));
const starsRange = computed(() => getStarsRangeState(stars.value, true));
const starsRangeStyle = computed(() => ({
  '--normalized': starsRange.value.normalized,
  '--w': starsRange.value.normalized * 100 + '%'
}));
const price = computed(() => calculateStarsCommissionAndWithdrawalPrice(stars.value, appConfig.value));

function t(key: LangPackKey, args?: any[]) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

async function loadSettings() {
  const linkedChat = props.payload.chat.linked_monoforum_id ?
    await Promise.resolve(manager.getChat(props.payload.chat.linked_monoforum_id)) :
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
    await manager.updateChannelPaidMessagesPrice(props.payload.chat.id, values.stars, values.enabled);
    initial.value = {enabled: enabled.value, stars: stars.value};
    props.tab.close();
  } finally {
    isSaving.value = false;
  }
}

async function confirmClose() {
  if(!hasChanges.value) return;

  const saveButtonOptions = {langKey: 'Save' as const};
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
    if((reason as ConfirmationPopupRejectReason) === 'closed') throw new Error();
    return;
  }

  await saveSettings();
  return true;
}

function setStarsFromEvent(event: Event) {
  stars.value = Math.round(unitsToStars((event.currentTarget as HTMLInputElement).valueAsNumber));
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
  if(!props.appConfig) {
    void import('@lib/apiManagerProxy').then(({default: apiManagerProxy}) => apiManagerProxy.getAppConfig()).then((config) => {
      if(!lifecycle.disposed) appConfig.value = config || {};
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
div.direct-messages-tab(data-testid="direct-messages-tab" :aria-busy="!isReady")
  template(v-if="isReady")
    .sidebar-left-section-container(data-testid="direct-messages-toggle-section")
      .sidebar-left-section
        .sidebar-left-section-content
          .row.no-subtitle.row-clickable.hover-effect(data-testid="direct-messages-toggle" @click="enabled = !enabled")
            .row-title-row.row-row
              .row-title {{ t('ChannelDirectMessages.Settings.SwitchLabel') }}
              .row-title.row-title-right
                div(:class="[staticSwitchStyles.StaticSwitch, enabled ? staticSwitchStyles.checked : '']" :aria-checked="enabled" role="switch")
                  div(:class="staticSwitchStyles.Background")
                  div(:class="staticSwitchStyles.Handle")
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('ChannelDirectMessages.Settings.SwitchLabelCaption') }}

    Transition(name="fade")
      .sidebar-left-section-container.overflow-hidden(v-if="enabled" data-testid="direct-messages-price-section")
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t('PaidMessages.SetPrice') }}
            div(:class="styles.Container" :style="starsRangeStyle")
              div(:class="styles.Row")
                div(:class="styles.Limit") 0
                div(:class="styles.Value" data-testid="direct-messages-stars-value") {{ t('Stars', [numberThousandSplitterForStars(String(stars))]) }}
                div(:class="[styles.Limit, styles.LimitLast]") {{ numberThousandSplitterForStars(String(totalStars)) }}
              div(:class="styles.InputWrapper")
                input(
                  type="range"
                  min="0"
                  :max="totalUnits"
                  step="1"
                  :value="starsRange.units"
                  data-testid="direct-messages-stars-input"
                  :aria-label="t('PaidMessages.SetPrice')"
                  @input="setStarsFromEvent"
                )
                div(:class="styles.Background")
                div(:class="styles.Thumb")
                div(:class="styles.Progress")
        .sidebar-left-section-caption.sidebar-left-section-content
          | {{ t('PaidMessages.SetPriceChannelDescription', [price.commissionPercents, price.willReceiveDollars]) }}
</template>
