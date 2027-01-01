<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import backend from '@backend';

const props = defineProps({
  peer: {type: Object, default: undefined},
  t: {type: Function, required: false}
});

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);

function translate(key, args) {
  if(typeof props.t === 'function') {
    return props.t(key, args);
  }
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

const isBotVerified = computed(() => Boolean(backend.model.peer.verificationIconId(props.peer)));
const isVerified = computed(() => backend.model.peer.isVerified(props.peer));
const isPremium = computed(() => backend.model.peer.isPremium(props.peer));
const isScam = computed(() => backend.model.peer.isScam(props.peer));
const isFake = computed(() => backend.model.peer.isFake(props.peer) && !backend.model.peer.isScam(props.peer));

const hasAnyBadge = computed(() => (
  isBotVerified.value ||
  isVerified.value ||
  isPremium.value ||
  isScam.value ||
  isFake.value
));

onMounted(() => {
  if(typeof props.t !== 'function') {
    i18nAdapter.subscribe(() => {
      languageVersion.value++;
    }, lifecycle);
  }
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
span.profile-badges(v-if="hasAnyBadge" data-testid="profile-badges")
  span.profile-badge.profile-badge-icon.profile-badge-bot-verified.tgico(
    v-if="isBotVerified"
    data-badge="bot-verification"
    role="img"
    aria-label="Verified by bot"
    title="Verified by bot"
  ) {{ getIconContent('menu_verification') }}
  span.profile-badge.profile-badge-icon.profile-badge-verified.tgico(
    v-if="isVerified"
    data-badge="verified"
    role="img"
    aria-label="Verified"
    title="Verified"
  ) {{ getIconContent('checkround_filled') }}
  span.profile-badge.profile-badge-icon.profile-badge-premium.tgico(
    v-if="isPremium"
    data-badge="premium"
    role="img"
    :aria-label="translate('LimitPremium')"
    :title="translate('LimitPremium')"
  ) {{ getIconContent('star_filled') }}
  span.profile-badge.profile-badge-pill.profile-badge-scam(
    v-if="isScam"
    data-badge="scam"
  ) {{ translate('ScamMessage') }}
  span.profile-badge.profile-badge-pill.profile-badge-fake(
    v-if="isFake"
    data-badge="fake"
  ) {{ translate('FakeMessage') }}
</template>

<style scoped lang="scss">
.profile-badges {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--ds-space-1);
  vertical-align: middle;
}

.profile-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  line-height: var(--ds-leading-none);
}

.profile-badge-icon {
  font-size: var(--ds-text-2xl);
}

.profile-badge-verified,
.profile-badge-bot-verified {
  color: var(--primary-color);
}

.profile-badge-premium {
  color: var(--primary-color);
}

.profile-badge-pill {
  padding: var(--ds-space-0-5) var(--ds-space-1-5);
  border: var(--ds-border-width-hairline) solid var(--danger-color);
  border-radius: var(--ds-radius-xs);
  color: var(--danger-color);
  font-size: var(--ds-text-2xs);
  font-weight: var(--ds-weight-bold);
  letter-spacing: var(--ds-tracking-wide);
  text-transform: uppercase;
}
</style>
