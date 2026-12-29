<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {filterCountries} from '@components/countryInputField';
import {moveCountrySelection} from '@components/popups/popupBatch2Model';
import getPollCountryName from '@helpers/getPollCountryName';
import I18n from '@lib/langPack';
import {getCountryEmoji} from '@vendor/emoji';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';

const props = defineProps({
  excludeVirtual: {type: Boolean, default: false},
  initial: {type: Array, default: () => []},
  getLimit: {type: Function, required: true},
  naming: {type: String, required: false},
  onLimitReached: {type: Function, required: true},
  onSelectionChange: {type: Function, required: true},
  registerSelection: {type: Function, required: true}
});
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const query = ref('');
const selected = shallowRef(new Set(props.initial));
const activeIndex = ref(0);
const list = shallowRef();

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function countryName(country) {
  languageVersion.value;
  if(props.naming === 'poll') return getPollCountryName(country.iso2);
  return I18n.format(country.default_name, true);
}

const countries = computed(() => {
  languageVersion.value;
  let result = filterCountries(query.value, props.excludeVirtual);
  if(props.naming === 'poll' && query.value.trim()) {
    const normalized = query.value.trim().toLocaleLowerCase();
    const pollMatches = filterCountries('', props.excludeVirtual)
      .filter((country) => countryName(country).toLocaleLowerCase().includes(normalized));
    result = [...new Map([...result, ...pollMatches].map((country) => [country.iso2, country])).values()];
  }
  return result.sort((left, right) => countryName(left).localeCompare(countryName(right)));
});

function toggle(country) {
  const next = new Set(selected.value);
  if(next.has(country.iso2)) next.delete(country.iso2);
  else {
    const limit = props.getLimit();
    if(limit && next.size >= limit) {
      props.onLimitReached();
      return;
    }
    next.add(country.iso2);
  }
  selected.value = next;
  props.onSelectionChange([...next]);
}

function handleNavigation(event) {
  if(event.key === 'Enter') {
    event.preventDefault();
    const country = countries.value[activeIndex.value];
    if(country) toggle(country);
    return;
  }
  const next = moveCountrySelection(activeIndex.value, event.key, countries.value.length);
  if(next === activeIndex.value && !['Home', 'End', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  activeIndex.value = next;
  void nextTick(() => list.value?.querySelector(`[data-country-index="${next}"]`)?.scrollIntoView({block: 'nearest'}));
}

watch(countries, () => activeIndex.value = countries.value.length ? 0 : -1);
i18n.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => props.registerSelection(
  () => [...selected.value],
  (values) => selected.value = new Set(values.map(String))
));
onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
.pick-country-content
  .pick-country-search
    StandardSearchInput(
      autofocus
      :model-value="query"
      aria-controls="pick-country-results"
      :aria-activedescendant="activeIndex >= 0 ? `pick-country-${activeIndex}` : undefined"
      :placeholder="t('Search')"
      :aria-label="t('Search')"
      @update:model-value="query = $event"
      @keydown="handleNavigation"
    )
  ul.pick-country-results#pick-country-results(ref="list" role="listbox" aria-multiselectable="true")
    li.pick-country-empty(v-if="!countries.length") {{ t('NoResults') }}
    li(
      v-for="(country, index) in countries"
      :id="`pick-country-${index}`"
      :key="country.iso2"
      :class="['pick-country-row', {'is-active': index === activeIndex}]"
      :data-country-index="index"
      role="option"
      :aria-selected="selected.has(country.iso2)"
      @mousemove="activeIndex = index"
    )
      label
        input(
          type="checkbox"
          :checked="selected.has(country.iso2)"
          @change="toggle(country)"
        )
        span.pick-country-emoji(aria-hidden="true") {{ getCountryEmoji(country.iso2) }}
        span.pick-country-name {{ countryName(country) }}
</template>

<style lang="scss">
.popup-pick-country-native .popup-container {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
}

.pick-country-search input {
  width: 100%;
  height: var(--ds-space-12);
  padding: 0 var(--ds-space-3-5);
  border: var(--ds-border-input);
  border-radius: var(--ds-radius-lg);
  outline: 0;
  background: transparent;
  color: var(--primary-text-color);
}

.pick-country-results {
  max-height: min(var(--ds-size-400), calc(100dvh - var(--ds-size-240)));
  margin: var(--ds-space-3) calc(var(--ds-space-5) * -1) calc(var(--ds-space-3) * -1);
  padding: var(--ds-space-1) 0;
  overflow: auto;
  list-style: none;
}

.pick-country-row {
  min-height: var(--ds-space-13);
  transition: background-color var(--ds-duration-fast) var(--ds-ease-standard);

  &:hover,
  &.is-active {
    background: var(--ds-hover-surface);
  }

  label {
    display: grid;
    grid-template-columns: var(--ds-space-5) var(--ds-space-8) minmax(0, 1fr);
    align-items: center;
    gap: var(--ds-space-2-5);
    min-height: var(--ds-space-13);
    padding: var(--ds-space-1-5) var(--ds-space-5);
    cursor: pointer;
  }
}

.pick-country-emoji {
  font-size: var(--ds-text-3xl);
}

.pick-country-empty {
  padding: var(--ds-space-8) var(--ds-space-5);
  color: var(--secondary-text-color);
  text-align: center;
}
</style>
