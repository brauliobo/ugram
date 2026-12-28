<script setup vapor>import {computed, onBeforeUnmount, ref} from 'vue';
import PrivacyType from '@appManagers/utils/privacy/privacyType';
import {getIconContent} from '@components/icon';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
const props = defineProps({
    state: {type: Object, required: true},
    tabId: {type: String, required: true},
    sectionId: {type: String, required: true},
    title: {type: null, required: true},
    exceptionTexts: {type: Array, required: true},
    onSelect: {type: Function, required: true},
    onOpenException: {type: Function, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const exceptionKeys = ['disallow', 'allow'];
const exceptionIcons = {
    disallow: 'deleteuser',
    allow: 'adduser'
};
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function summaryText(key) {
    const parts = props.state.exceptions[key].summary;
    const delimiter = t('AutoDownloadSettings.Delimeter');
    return parts.map(({key: langPackKey, args}) => t(langPackKey, args)).join(delimiter);
}
const isReady = computed(() => props.state.ready);
onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
div.privacy-global-section-block(:data-ready="isReady ? 'true' : 'false'")
  .sidebar-left-section-container.privacy-section(:data-testid="'privacy-section-' + props.sectionId")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t(props.title) }}
          form(:data-testid="'privacy-radio-group-' + props.sectionId")
            .row.no-subtitle.row-clickable.hover-effect(
              v-for="option in props.state.radioOptions"
              :key="option.type"
              :data-testid="'privacy-option-' + props.tabId + '-' + option.type"
              @click.prevent="props.onSelect(option.type)"
            )
              .row-title
                label.radio-field
                  input(
                    type="radio"
                    :name="'privacy-' + props.tabId + '-' + props.sectionId"
                    :value="option.type"
                    :checked="props.state.type === option.type"
                    :aria-label="t(option.label)"
                  )
                  .radio-field-main(:class="{'is-locked': props.state.locked && option.type !== PrivacyType.Everybody}")
                    span.radio-field-lock.tgico.tgico-premium_lock(v-if="props.state.locked && option.type !== PrivacyType.Everybody")
                    | {{ t(option.label) }}
      .sidebar-left-section-caption.sidebar-left-section-content(v-if="props.state.caption") {{ t(props.state.caption) }}

  .sidebar-left-section-container.privacy-exceptions(:class="{hide: !props.state.showExceptions}" :data-testid="'privacy-exceptions-' + props.sectionId")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('PrivacyExceptions') }}
          .row.row-with-padding.row-with-icon.row-clickable.hover-effect(
            v-for="key in exceptionKeys"
            v-show="props.state.exceptions[key].visible"
            :key="key"
            :data-testid="'privacy-exception-' + props.sectionId + '-' + key"
            @click="props.onOpenException(key)"
          )
            .row-title {{ t(props.exceptionTexts[key === 'allow' ? 1 : 0]) }}
            .row-subtitle {{ summaryText(key) }}
            span.row-icon.tgico(:class="'tgico-' + exceptionIcons[key]") {{ getIconContent(exceptionIcons[key]) }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('PrivacySettingsController.PeerInfo') }}
</template>
