<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import PrivacyType from '@appManagers/utils/privacy/privacyType';
import PrivacyGlobalSection from '@components/vueTabs/PrivacyGlobalSection.vue';
import PopupPremium from '@components/popups/premium';
import rootScope from '@lib/rootScope';
import { createAdapterLifecycle, createI18nAdapter, subscribeToRootScopeEvent } from '@/vue/adapters';
import { createPrivacyGlobalManager, LastSeenPrivacyController } from '@components/vueTabs/privacyGlobalSettingsController';
const props = defineProps({
    tab: { type: Object, required: true },
    globalPrivacy: { type: Object, required: true }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const controller = new LastSeenPrivacyController({
    globalPrivacy: props.globalPrivacy,
    managers: createPrivacyGlobalManager(),
    premium: rootScope.getPremium(),
    onPrivacySaved: props.tab.onPrivacySaved
});
const draft = reactive(controller.draft);
const sectionState = ref(controller.section.getSnapshot());
const isPremium = ref(rootScope.getPremium());
const languageVersion = ref(0);
const exceptionTexts = [
    'PrivacySettingsController.NeverShare',
    'PrivacySettingsController.AlwaysShare'
];
const unsubscribeSection = controller.section.subscribe((state) => {
    sectionState.value = state;
});
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
subscribeToRootScopeEvent('premium_toggle', (value) => {
    isPremium.value = value;
}, lifecycle);
const canHideReadTime = computed(() => {
    const state = sectionState.value;
    return state.type !== PrivacyType.Everybody || controller.section.peerIds.disallow.length > 0;
});
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function getChecked(event) {
    return event.currentTarget.checked;
}
function selectOption(type) {
    controller.section.setType(type);
}
function openException(key) {
    return __awaiter(this, void 0, void 0, function* () {
        yield controller.section.ready;
        if (lifecycle.disposed)
            return;
        const exception = controller.section.getSnapshot().exceptions[key];
        if (!exception.visible)
            return;
        const selection = controller.section.getExceptionSelection(key);
        props.tab.openException({
            title: exceptionTexts[key === 'allow' ? 1 : 0],
            selectedPeerIds: selection.peerIds,
            selectedExtras: selection.extras,
            onSelected: (peerIds, extras) => controller.section.setExceptionSelection(key, peerIds, extras)
        });
    });
}
function setHideReadTime(event) {
    draft.hideReadTime = getChecked(event);
}
onMounted(() => {
    props.tab.container.classList.add('privacy-tab', 'privacy-last-seen');
});
onBeforeUnmount(() => {
    unsubscribeSection();
    lifecycle.dispose();
    void controller.destroy();
    props.tab.container.classList.remove('privacy-tab', 'privacy-last-seen');
});</script>

<template lang="pug">
div.privacy-tab-content.privacy-last-seen-content(
  data-testid="privacy-tab-last-seen"
  :aria-busy="!sectionState.ready"
  :data-ready="sectionState.ready ? 'true' : 'false'"
)
  PrivacyGlobalSection(
    :state="sectionState"
    tab-id="last-seen"
    section-id="last-seen"
    title="LastSeenTitle"
    :exception-texts="exceptionTexts"
    :on-select="selectOption"
    :on-open-exception="openException"
  )

  .sidebar-left-section-container.privacy-last-seen-hide-read-time(
    :class="{hide: !canHideReadTime}"
    data-testid="privacy-last-seen-hide-read-time-section"
  )
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          label.row.no-subtitle.row-clickable.hover-effect(data-testid="privacy-last-seen-hide-read-time")
            .row-title-row.row-row
              .row-title {{ t('HideReadTime') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    :checked="draft.hideReadTime"
                    :aria-label="t('HideReadTime')"
                    @change="setHideReadTime"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('HideReadTimeInfo') }}

  .sidebar-left-section-container.privacy-last-seen-premium(
    :class="{hide: !canHideReadTime}"
    data-testid="privacy-last-seen-premium-section"
  )
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          button.btn-primary.btn-transparent.primary(
            type="button"
            data-testid="privacy-last-seen-premium-button"
            @click="PopupPremium.show()"
          ) {{ t(isPremium ? 'PrivacyLastSeenPremiumForPremium' : 'PrivacyLastSeenPremium') }}
    .sidebar-left-section-caption.sidebar-left-section-content {{ t(isPremium ? 'PrivacyLastSeenPremiumInfoForPremium' : 'PrivacyLastSeenPremiumInfo') }}
</template>
