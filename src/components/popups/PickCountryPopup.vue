<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {filterCountries} from '@components/countryInputField';
import {moveCountrySelection} from '@components/popups/popupBatch2Model';
import getPollCountryName from '@helpers/getPollCountryName';
import I18n from '@lib/langPack';
import {getCountryEmoji} from '@vendor/emoji';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import DsCheckCircle from '@/vue/common/DsCheckCircle.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsStateBlock from '@/vue/common/DsStateBlock.vue';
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
    li(v-if="!countries.length")
      DsStateBlock(kind="empty" compact :message="t('NoResults')")
    li(
      v-for="(country, index) in countries"
      :id="`pick-country-${index}`"
      :key="country.iso2"
      :data-country-index="index"
      role="option"
      :aria-selected="selected.has(country.iso2)"
      @mousemove="activeIndex = index"
    )
      DsRow(
        clickable
        compact
        single-line
        :selected="index === activeIndex"
        :title="countryName(country)"
        @click="toggle(country)"
      )
        template(#leading="")
          span.pick-country-emoji(aria-hidden="true") {{ getCountryEmoji(country.iso2) }}
        template(#trailing="")
          DsCheckCircle(:checked="selected.has(country.iso2)" size="md")
</template>

<style lang="scss">
.popup-pick-country-native .popup-container {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
}

.pick-country-results {
  max-height: min(var(--ds-size-400), calc(100dvh - var(--ds-size-240)));
  margin: var(--ds-space-3) calc(var(--ds-space-5) * -1) calc(var(--ds-space-3) * -1);
  padding: var(--ds-space-1) var(--ds-space-2);
  overflow: auto;
  list-style: none;
}

.pick-country-emoji {
  font-size: var(--ds-text-3xl);
}
</style>
