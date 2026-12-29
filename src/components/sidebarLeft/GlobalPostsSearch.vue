<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {STARS_CURRENCY} from '@appManagers/constants';
import styles from '@components/sidebarLeft/globalPostsSearch.module.scss';

const props = defineProps({controller: {type: Object, required: true}});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const state = ref(props.controller.getSnapshot());
const resultsHost = ref();
const unsubscribe = props.controller.subscribe((next) => {
  state.value = next;
  void nextTick(() => {
    if(resultsHost.value) props.controller.attachResultHost(resultsHost.value);
  });
});
const titleKey = computed(() => {
  if(!state.value.isPremium) return 'PostsSearch.Title';
  return state.value.flood?.remains === 0 ? 'PostsSearch.TitleLimited' : 'PostsSearch.Title';
});
const description = computed(() => {
  languageVersion.value;
  return state.value.isPremium && state.value.flood?.remains === 0 ?
    i18n.t('PostsSearch.DescriptionLimited', [String(state.value.flood.total_daily)]) :
    i18n.t('PostsSearch.Description');
});
const buttonMode = computed(() => {
  if(!state.value.isPremium) return 'premium';
  if(!state.value.query || !state.value.canShowButtonAfterEmpty) return '';
  return state.value.remainingUntilReset ? 'paid' : 'search';
});
const paidAmount = computed(() => paymentsWrapCurrencyAmount(
  state.value.flood?.stars_amount || 0,
  STARS_CURRENCY,
  false,
  false,
  true
));
const t = (key, args) => {
  languageVersion.value;
  return i18n.t(key, args);
};

onMounted(() => {
  if(resultsHost.value) props.controller.attachResultHost(resultsHost.value);
  i18n.subscribe(() => languageVersion.value++, lifecycle);
});
onBeforeUnmount(() => {
  unsubscribe();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.global-posts-search(data-testid="global-posts-search")
  .global-posts-results(:class="styles.results" ref="resultsHost" v-show="state.results.length")
  .global-posts-loading(v-if="state.loading && !state.results.length" role="status" :aria-label="t('Loading')")
    .preloader
  .global-posts-placeholder(v-else-if="!state.results.length" :class="styles.placeholder")
    template(v-if="state.placeholder")
      .global-posts-title(:class="styles.title") {{ t(titleKey) }}
      .global-posts-description(:class="styles.description") {{ description }}
      button.btn-primary.btn-color-primary.global-posts-button(
        v-if="buttonMode === 'premium'"
        type="button"
        :class="styles.button"
        @click="controller.openPremium"
      ) {{ t('PostsSearch.SubscribeToPremium') }}
      button.btn-primary.btn-color-primary.global-posts-button(
        v-else-if="buttonMode === 'paid'"
        type="button"
        :class="[styles.button, styles.buttonPaidSearch]"
        @click="controller.searchPaid"
      )
        span {{ t('PostsSearch.SearchFor', [paidAmount]) }}
        span(:class="styles.remainingUntilReset") {{ t('PostsSearch.FreeUnlocksIn', [state.remainingUntilReset]) }}
      button.btn-primary.btn-color-primary.global-posts-button(
        v-else-if="buttonMode === 'search'"
        type="button"
        :class="styles.button"
        @click="controller.searchFree"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('search') }}
        span {{ t('Search') }}
        span(:class="styles.searchQuery") {{ state.query }}
        span.tgico(aria-hidden="true") {{ getIconContent('next') }}
      .global-posts-footer(v-if="!state.isPremium" :class="styles.footer") {{ t('PostsSearch.NeedPremium') }}
      .global-posts-footer(
        v-else-if="state.flood && state.flood.remains > 0"
        :class="styles.footer"
      ) {{ t('PostsSearch.FreeSearches', [String(state.flood.remains)]) }}
    .global-posts-empty(v-else) {{ t(state.error ? 'Error.AnError' : 'Chat.Search.NothingFound') }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.global-posts-search {
  min-width: 0;
}

.global-posts-loading {
  display: grid;
  min-height: var(--ds-size-192);
  place-items: center;
}

.global-posts-results {
  min-width: 0;
}

@media (max-width: bp.$mobile-max) {
  .global-posts-placeholder {
    margin-top: clamp(var(--ds-space-16), 22vh, var(--ds-space-16));
  }
}
</style>
