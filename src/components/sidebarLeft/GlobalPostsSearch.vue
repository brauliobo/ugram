<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {STARS_CURRENCY} from '@appManagers/constants';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsStack from '@/vue/common/DsStack.vue';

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
  .global-posts-results(ref="resultsHost" v-show="state.results.length")
  .global-posts-loading(v-if="state.loading && !state.results.length" role="status" :aria-label="t('Loading')")
    .preloader
  DsStack.global-posts-placeholder(v-else-if="!state.results.length" direction="column" align="center" justify="center" gap="sm")
    template(v-if="state.placeholder")
      .global-posts-title {{ t(titleKey) }}
      .global-posts-description {{ description }}
      DsButton.global-posts-button(
        v-if="buttonMode === 'premium'"
        variant="primary"
        @click="controller.openPremium"
      ) {{ t('PostsSearch.SubscribeToPremium') }}
      DsButton.global-posts-button.is-paid-search(
        v-else-if="buttonMode === 'paid'"
        variant="primary"
        @click="controller.searchPaid"
      )
        span {{ t('PostsSearch.SearchFor', [paidAmount]) }}
        span.global-posts-remaining {{ t('PostsSearch.FreeUnlocksIn', [state.remainingUntilReset]) }}
      DsButton.global-posts-button(
        v-else-if="buttonMode === 'search'"
        variant="primary"
        @click="controller.searchFree"
      )
        DsIcon(name="search")
        span {{ t('Search') }}
        span.global-posts-query {{ state.query }}
        DsIcon(name="next")
      .global-posts-footer(v-if="!state.isPremium") {{ t('PostsSearch.NeedPremium') }}
      .global-posts-footer(
        v-else-if="state.flood && state.flood.remains > 0"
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
  overflow: hidden;
}

.global-posts-placeholder {
  margin-top: clamp(var(--ds-space-16), 28vh, var(--ds-space-16));
  padding-inline: var(--ds-space-4);
  text-align: center;
  text-wrap: balance;
}

.global-posts-title {
  font-size: var(--type-topbar-size);
  line-height: var(--type-topbar-leading);
  font-weight: var(--font-weight-bold);
}

.global-posts-description {
  color: var(--secondary-text-color);
}

.global-posts-button {
  height: var(--ds-space-10-5);
  width: var(--ds-size-240);
  padding-inline: var(--ds-space-4);
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;

  &.is-paid-search {
    height: var(--ds-space-11-5);

    :deep(.ds-button__label) {
      flex-direction: column;
      gap: 0;
    }
  }
}

.global-posts-remaining {
  font-size: var(--type-caption-size);
  line-height: var(--type-caption-leading);
  font-weight: var(--font-weight-normal);
  opacity: 0.8;
}

.global-posts-query {
  opacity: 0.8;
  overflow: hidden;
  text-overflow: ellipsis;
}

.global-posts-footer {
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size);
  line-height: var(--type-caption-leading);
}

@media (max-width: bp.$mobile-max) {
  .global-posts-placeholder {
    margin-top: clamp(var(--ds-space-16), 18vh, var(--ds-space-16));
  }

  .global-posts-button {
    max-width: 100%;
  }
}
</style>
