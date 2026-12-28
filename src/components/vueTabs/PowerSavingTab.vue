<script setup vapor>import {computed, onBeforeUnmount, ref, shallowRef} from 'vue';
import {toastNew} from '@components/toast';
import {POWER_SAVING_OPTIONS, isPowerSavingOptionChecked, updatePowerSavingOption} from '@components/sidebarLeft/tabs/powerSavingModel';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter} from '@/vue/adapters';
const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const languageVersion = ref(0);
const expandedKeys = ref([]);
const featureOptions = POWER_SAVING_OPTIONS.filter((option) => option.key !== 'all');
settingsAdapter.subscribe(({settings: nextSettings}) => {
    settings.value = nextSettings;
}, lifecycle);
i18nAdapter.subscribe(() => {
    languageVersion.value += 1;
}, lifecycle);
onBeforeUnmount(() => lifecycle.dispose());
const liteMode = computed(() => settings.value.liteMode);
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function optionLabel(option) {
    const translated = t(option.label);
    if(option.fallbackLabel && (!translated || translated === option.label)) {
        return option.fallbackLabel;
    }
    return translated;
}
function isChecked(option) {
    return isPowerSavingOptionChecked(liteMode.value, option);
}
function isDisabled(option) {
    return option.key !== 'all' && liteMode.value.all;
}
function isExpanded(key) {
    return expandedKeys.value.includes(key);
}
function toggleExpanded(key) {
    expandedKeys.value = isExpanded(key) ?
        expandedKeys.value.filter((expandedKey) => expandedKey !== key) :
        [...expandedKeys.value, key];
}
function getNestedCounter(option) {
    const nested = option.nested || [];
    const checked = nested.filter((nestedOption) => isChecked(nestedOption)).length;
    return `${checked}/${nested.length}`;
}
function getChecked(event) {
    return event.currentTarget.checked;
}
function persistLiteMode(nextLiteMode) {
    void settingsAdapter.set('liteMode', nextLiteMode);
    settings.value = settingsAdapter.getSnapshot();
}
function showDisableAlert() {
    toastNew({langPackKey: 'LiteMode.DisableAlert'});
}
function handleOptionClick(event, option) {
    if(option.key === 'all') {
        return;
    }
    const target = event.target;
    const isCheckboxClick = target instanceof HTMLElement && !!target.closest('.checkbox-field');
    if(isDisabled(option)) {
        event.preventDefault();
        showDisableAlert();
        return;
    }
    if(option.nested && isCheckboxClick) {
        event.preventDefault();
        persistLiteMode(updatePowerSavingOption(liteMode.value, option, !isChecked(option)));
        return;
    }
    if(option.nested) {
        toggleExpanded(option.key);
    }
}
function handleOptionChange(option, event) {
    if(isDisabled(option)) {
        showDisableAlert();
        return;
    }
    persistLiteMode(updatePowerSavingOption(liteMode.value, option, getChecked(event)));
}
</script>

<template lang="pug">
form.power-saving-form(data-testid="power-saving-root")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .row.no-subtitle.row-clickable.hover-effect.accordion-row(
            data-testid="power-saving-row-all"
            @click="handleOptionClick($event, POWER_SAVING_OPTIONS[0])"
          )
            .row-title-row.row-row
              .row-title {{ t(POWER_SAVING_OPTIONS[0].label) }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="power-saving-all"
                    :checked="isChecked(POWER_SAVING_OPTIONS[0])"
                    :aria-label="t(POWER_SAVING_OPTIONS[0].label)"
                    @change="handleOptionChange(POWER_SAVING_OPTIONS[0], $event)"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('LiteMode.Info') }}

  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          template(v-for="option in featureOptions" :key="option.key")
            .row.no-subtitle.row-clickable.hover-effect.accordion-row(
              :data-testid="'power-saving-row-' + option.key"
              :class="{'accordion-toggler': option.nested, 'accordion-toggler-expanded': option.nested && isExpanded(option.key), 'is-fake-disabled': isDisabled(option)}"
              @click="handleOptionClick($event, option)"
            )
              .row-title-row.row-row
                .row-title
                  | {{ optionLabel(option) }}
                  template(v-if="option.nested")
                    |&nbsp;
                    b.accordion-counter {{ getNestedCounter(option) }}
                    span.icon-down.accordion-icon
                .row-title.row-title-right
                  label.checkbox-field.checkbox-field-toggle
                    input.checkbox-field-input(
                      type="checkbox"
                      :data-testid="'power-saving-' + option.key"
                      :checked="isChecked(option)"
                      :disabled="!!option.nested || isDisabled(option)"
                      :class="{'is-fake-disabled': isDisabled(option)}"
                      :aria-label="optionLabel(option)"
                      @change="handleOptionChange(option, $event)"
                    )
                    .checkbox-toggle
                      .checkbox-toggle-circle
            .accordion(
              v-if="option.nested"
              :class="{'is-expanded': isExpanded(option.key)}"
              :style="{'--max-height': option.nested.length * 48 + 'px'}"
            )
              .row.no-subtitle.row-clickable.hover-effect.accordion-row(
                v-for="nestedOption in option.nested"
                :key="nestedOption.key"
                :data-testid="'power-saving-row-' + nestedOption.key"
                :class="{'is-fake-disabled': isDisabled(nestedOption)}"
                @click="handleOptionClick($event, nestedOption)"
              )
                .row-title-row.row-row
                  .row-title {{ optionLabel(nestedOption) }}
                  .row-title.row-title-right
                    label.checkbox-field.checkbox-field-toggle
                      input.checkbox-field-input(
                        type="checkbox"
                        :data-testid="'power-saving-' + nestedOption.key"
                        :checked="isChecked(nestedOption)"
                        :disabled="isDisabled(nestedOption)"
                        :class="{'is-fake-disabled': isDisabled(nestedOption)}"
                        :aria-label="optionLabel(nestedOption)"
                        @change="handleOptionChange(nestedOption, $event)"
                      )
                      .checkbox-toggle
                        .checkbox-toggle-circle
</template>
