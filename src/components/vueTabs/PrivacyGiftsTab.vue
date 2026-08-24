<script setup lang="ts">
import {onBeforeUnmount, onMounted, reactive, ref} from 'vue';
import type {GlobalPrivacySettings} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import PrivacyType from '@appManagers/utils/privacy/privacyType';
import type {PrivacyExceptionKey} from '@components/privacySectionModel';
import PrivacyGlobalSection from '@components/vueTabs/PrivacyGlobalSection.vue';
import PopupPremium from '@components/popups/premium';
import {hideToast, toastNew} from '@components/toast';
import anchorCallback from '@helpers/dom/anchorCallback';
import cancelEvent from '@helpers/dom/cancelEvent';
import rootScope from '@lib/rootScope';
import {
  createAdapterLifecycle,
  createI18nAdapter,
  subscribeToRootScopeEvent
} from '@/vue/adapters';
import {
  createPrivacyGlobalManager,
  GiftsPrivacyController,
  type GlobalPrivacyTabBridge
} from '@components/vueTabs/privacyGlobalSettingsController';
import {
  GIFT_TYPE_TOGGLES,
  type GiftTypeFlag
} from '@components/vueTabs/privacyGlobalSettingsModel';

const props = defineProps<{
  tab: GlobalPrivacyTabBridge,
  globalPrivacy: GlobalPrivacySettings
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const isPremium = ref(rootScope.getPremium());
const controller = new GiftsPrivacyController({
  globalPrivacy: props.globalPrivacy,
  managers: createPrivacyGlobalManager(),
  premium: isPremium.value,
  onPrivacySaved: props.tab.onPrivacySaved
});
const draft = reactive(controller.draft);
const sectionState = ref(controller.section.getSnapshot());
const languageVersion = ref(0);
const exceptionTexts: [LangPackKey, LangPackKey] = [
  'PrivacySettingsController.NeverAllow',
  'PrivacySettingsController.AlwaysAllow'
];

const unsubscribeSection = controller.section.subscribe((state) => {
  sectionState.value = state;
});

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

subscribeToRootScopeEvent('premium_toggle', (value) => {
  isPremium.value = value;
  controller.setPremium(value);
}, lifecycle);

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function getChecked(event: Event) {
  return (event.currentTarget as HTMLInputElement).checked;
}

function selectOption(type: PrivacyType) {
  controller.section.setType(type);
}

async function openException(key: PrivacyExceptionKey) {
  await controller.section.ready;
  if(lifecycle.disposed) return;

  const exception = controller.section.getSnapshot().exceptions[key];
  if(!exception.visible) return;

  const selection = controller.section.getExceptionSelection(key);
  props.tab.openException({
    title: exceptionTexts[key === 'allow' ? 1 : 0],
    selectedPeerIds: selection.peerIds,
    selectedExtras: selection.extras,
    allowMiniApps: true,
    onSelected: (peerIds, extras) => controller.section.setExceptionSelection(key, peerIds, extras)
  });
}

function showPremiumToast(event?: Event) {
  if(event) cancelEvent(event);
  toastNew({
    langPackKey: 'Privacy.GiftsPremiumError',
    langPackArguments: [anchorCallback(() => {
      hideToast();
      PopupPremium.show();
    })]
  });
}

function setGiftType(flag: GiftTypeFlag, event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  if(controller.setGiftType(flag, getChecked(event))) return;
  input.checked = draft.giftTypes[flag];
  showPremiumToast(event);
}

function setShowGiftsButton(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  if(controller.setShowGiftsButton(getChecked(event))) return;
  input.checked = draft.showGiftsButton;
  showPremiumToast(event);
}

onMounted(() => {
  props.tab.container.classList.add('privacy-tab', 'privacy-gifts');
});

onBeforeUnmount(() => {
  unsubscribeSection();
  lifecycle.dispose();
  void controller.destroy();
  props.tab.container.classList.remove('privacy-tab', 'privacy-gifts');
});
</script>

<template lang="pug">
div.privacy-tab-content.privacy-gifts-content(
  data-testid="privacy-tab-gifts"
  :aria-busy="!sectionState.ready"
  :data-ready="sectionState.ready ? 'true' : 'false'"
)
  PrivacyGlobalSection(
    :state="sectionState"
    tab-id="gifts"
    section-id="gifts"
    title="Privacy.Gifts"
    :exception-texts="exceptionTexts"
    :on-select="selectOption"
    :on-open-exception="openException"
  )

  .sidebar-left-section-container.privacy-gifts-types(data-testid="privacy-gifts-types")
    .sidebar-left-section
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('Privacy.GiftsAcceptedTypes') }}
        template(v-for="toggle in GIFT_TYPE_TOGGLES" :key="toggle.flag")
          label.row.no-subtitle.row-clickable.hover-effect(:data-testid="'privacy-gifts-type-' + toggle.flag")
            .row-title-row.row-row
              .row-title {{ t(toggle.langKey) }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    :checked="draft.giftTypes[toggle.flag]"
                    :aria-label="t(toggle.langKey)"
                    @change="setGiftType(toggle.flag, $event)"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('Privacy.GiftsAcceptedTypesInfo') }}

  .sidebar-left-section-container.privacy-gifts-show-icon(data-testid="privacy-gifts-show-icon-section")
    .sidebar-left-section
      .sidebar-left-section-content
        label.row.no-subtitle.row-clickable.hover-effect(data-testid="privacy-gifts-show-icon")
          .row-title-row.row-row
            .row-title {{ t('Privacy.GiftsShowIcon') }}
            .row-title.row-title-right
              label.checkbox-field.checkbox-field-toggle
                input.checkbox-field-input(
                  type="checkbox"
                  :checked="draft.showGiftsButton"
                  :aria-label="t('Privacy.GiftsShowIcon')"
                  @change="setShowGiftsButton"
                )
                .checkbox-toggle
                  .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('Privacy.GiftsShowIconInfo') }}
</template>
