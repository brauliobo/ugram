<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {toastNew} from '@components/toast';
import rootScope from '@lib/rootScope';
import {
  createAdapterLifecycle,
  createI18nAdapter,
  createManagerAccess,
  subscribeToRootScopeEvent
} from '@/vue/adapters';
import {
  formatBusinessOverview,
  normalizeBusinessChatLinksResult,
  normalizeQuickRepliesResult
} from '@components/vueTabs/business/businessModel';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StandardTextarea from '@/vue/common/StandardTextarea.vue';

const props = defineProps({
  tab: {type: Object, required: true},
  managers: {type: Object, required: false},
  navigation: {type: Object, required: false}
});

const managerAccess = props.managers ? undefined : createManagerAccess(props.tab?.managers);
const businessManager = props.managers?.appBusinessManager || managerAccess.get('appBusinessManager');
const profileManager = props.managers?.appProfileManager || managerAccess.get('appProfileManager');

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const loading = ref(true);
const loadError = ref(false);
const fullUser = shallowRef({});
const quickReplies = shallowRef([]);
const chatLinks = shallowRef([]);
const connectedBot = shallowRef(undefined);

const introTitle = ref('');
const introDescription = ref('');
const savingIntro = ref(false);

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

const summary = computed(() => formatBusinessOverview(fullUser.value, {
  quickReplies: quickReplies.value,
  chatLinks: chatLinks.value,
  connectedBot: connectedBot.value
}));

const hubRows = computed(() => [
  {
    id: 'hours',
    icon: 'clock',
    label: t('BusinessHoursProfile'),
    subtitle: 'Set your opening hours and timezone',
    value: summary.value.hours || t('ChatAutomation.Off'),
    testId: 'business-row-hours'
  },
  {
    id: 'location',
    icon: 'location',
    label: t('BusinessProfileLocation'),
    subtitle: 'Display your address on your profile',
    value: summary.value.location || t('ChatAutomation.Off'),
    testId: 'business-row-location'
  },
  {
    id: 'quickReplies',
    icon: 'reply',
    label: 'Quick Replies',
    subtitle: 'Create slash shortcuts for fast replies',
    value: summary.value.quickReplies || '0',
    testId: 'business-row-quick-replies'
  },
  {
    id: 'messages',
    icon: 'message',
    label: 'Greeting & Away Messages',
    subtitle: 'Automate first-contact and away replies',
    value: summary.value.messages || t('ChatAutomation.Off'),
    testId: 'business-row-messages'
  },
  {
    id: 'chatLinks',
    icon: 'link',
    label: 'Chat Links',
    subtitle: 'Create t.me/m/ links with pre-filled messages',
    value: summary.value.chatLinks || '0',
    testId: 'business-row-chat-links'
  },
  {
    id: 'chatbots',
    icon: 'bots',
    label: t('ChatAutomation.HeroTitle'),
    subtitle: 'Connect a bot to handle private chats',
    value: summary.value.chatbots || t('ChatAutomation.Off'),
    testId: 'business-row-chatbots'
  }
]);

function getMyUserId() {
  const myId = rootScope.myId;
  return typeof myId?.toUserId === 'function' ? myId.toUserId() : myId;
}

function syncIntroFromUser(user) {
  introTitle.value = user?.business_intro?.title || '';
  introDescription.value = user?.business_intro?.description || '';
}

async function loadOverview() {
  loading.value = true;
  loadError.value = false;
  try {
    const userId = getMyUserId();
    const [profileRes, repliesRes, linksRes, botRes] = await Promise.all([
      profileManager?.getProfile ? profileManager.getProfile(userId).catch(() => ({})) : Promise.resolve({}),
      businessManager?.getQuickReplies ? businessManager.getQuickReplies().catch(() => []) : Promise.resolve([]),
      businessManager?.getBusinessChatLinks ? businessManager.getBusinessChatLinks().catch(() => []) : Promise.resolve([]),
      businessManager?.getConnectedBot ? businessManager.getConnectedBot().catch(() => undefined) : Promise.resolve(undefined)
    ]);
    if(lifecycle.disposed) return;
    fullUser.value = profileRes || {};
    syncIntroFromUser(fullUser.value);
    quickReplies.value = normalizeQuickRepliesResult(repliesRes).replies;
    chatLinks.value = normalizeBusinessChatLinksResult(linksRes);
    connectedBot.value = botRes;
  } catch{
    if(!lifecycle.disposed) {
      loadError.value = true;
    }
  } finally {
    if(!lifecycle.disposed) {
      loading.value = false;
    }
  }
}

function openSection(id) {
  if(id === 'hours') {
    props.navigation?.openHours?.({workHours: fullUser.value?.business_work_hours});
  } else if(id === 'location') {
    props.navigation?.openLocation?.({location: fullUser.value?.business_location});
  } else if(id === 'quickReplies') {
    props.navigation?.openQuickReplies?.();
  } else if(id === 'messages') {
    props.navigation?.openMessages?.({
      greeting: fullUser.value?.business_greeting_message,
      away: fullUser.value?.business_away_message
    });
  } else if(id === 'chatLinks') {
    props.navigation?.openChatLinks?.();
  } else if(id === 'chatbots') {
    props.navigation?.openChatbots?.(connectedBot.value);
  }
}

async function saveIntro() {
  if(!businessManager?.updateBusinessIntro || savingIntro.value) return;
  savingIntro.value = true;
  try {
    const title = introTitle.value.trim();
    const description = introDescription.value.trim();
    const payload = title || description ? {title, description} : undefined;
    await businessManager.updateBusinessIntro(payload);
    fullUser.value = {...fullUser.value, business_intro: payload};
    toastNew({langPackKey: 'Saved'});
  } finally {
    if(!lifecycle.disposed) {
      savingIntro.value = false;
    }
  }
}

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

subscribeToRootScopeEvent('business_settings_update', ({field, value}) => {
  if(!field) return;
  fullUser.value = {...fullUser.value, [field]: value};
  if(field === 'business_intro') {
    syncIntroFromUser(fullUser.value);
  }
}, lifecycle);

subscribeToRootScopeEvent('quick_replies_update', (replies) => {
  quickReplies.value = normalizeQuickRepliesResult(replies).replies;
}, lifecycle);

subscribeToRootScopeEvent('business_chat_links_update', (links) => {
  chatLinks.value = normalizeBusinessChatLinksResult(links);
}, lifecycle);

subscribeToRootScopeEvent('chat_automation_update', (bot) => {
  connectedBot.value = bot;
}, lifecycle);

onMounted(() => {
  props.tab?.container?.classList?.add('telegram-business-container');
  void loadOverview();
});

onBeforeUnmount(() => {
  props.tab?.container?.classList?.remove('telegram-business-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
DsStack.business-tab(gap="md" data-testid="telegram-business-tab")
  DsStack.business-hero(gap="sm" align="center" data-testid="telegram-business-hero")
    .business-hero-emblem
      DsIcon(name="star" size="2xl" accent)
    .business-hero-title Telegram Business
    .business-hero-subtitle Manage business hours, location, quick replies, automated messages, chat links, and chatbots.

  .business-error-message(v-if="loadError" data-testid="telegram-business-error") {{ t('ChatAutomation.LoadFailed') }}

  DsSection(variant="card" :padded="false" gap="xs" data-testid="telegram-business-sections")
    DsRow(
      v-for="row in hubRows"
      :key="row.id"
      clickable
      :title="row.label"
      :subtitle="row.subtitle"
      :test-id="row.testId"
      @click="openSection(row.id)"
    )
      template(#leading)
        DsIcon(:name="row.icon" size="lg" accent)
      template(#trailing)
        span.business-row-value(:data-testid="row.testId + '-value'") {{ row.value }}

  DsSection(title="Start Page" variant="card" gap="md" data-testid="telegram-business-intro-section")
    DsStack(gap="xs")
      label.business-label(for="business-intro-title") {{ t('Rank.Label') }}
      input#business-intro-title.business-input(
        type="text"
        :value="introTitle"
        placeholder="Welcome title for empty chats"
        data-testid="business-intro-title"
        @input="introTitle = $event.target.value"
      )
    DsStack(gap="xs")
      label.business-label(for="business-intro-description") {{ t('DescriptionPlaceholder') }}
      StandardTextarea(
        input-id="business-intro-description"
        input-test-id="business-intro-description"
        :model-value="introDescription"
        placeholder="Short message shown before customers write"
        :aria-label="t('DescriptionPlaceholder')"
        variant="plain"
        @update:model-value="introDescription = $event"
      )
    DsStack(direction="row" gap="sm" align="center" wrap)
      DsButton(
        variant="primary"
        size="sm"
        :disabled="savingIntro"
        test-id="business-intro-save"
        @click="saveIntro"
      ) {{ t('Save') }}
</template>

<style scoped>
.business-tab {
  padding-bottom: var(--ds-space-8);
}

.business-hero {
  text-align: center;
  padding: var(--ds-space-5) var(--ds-space-4) var(--ds-space-3);
}

.business-hero-emblem {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-14);
  height: var(--ds-space-14);
  border-radius: var(--ds-radius-2xl);
  background: var(--ds-surface-accent-subtle);
}

.business-hero-title {
  font-size: var(--ds-text-xl);
  line-height: var(--ds-leading-heading);
  font-weight: var(--ds-weight-semibold);
  color: var(--ds-text-primary);
}

.business-hero-subtitle {
  max-width: var(--ds-size-320);
  font-size: var(--ds-text-base);
  line-height: var(--ds-leading-snug);
  color: var(--ds-text-secondary);
}

.business-row-value {
  color: var(--ds-text-secondary);
  font-size: var(--ds-text-md);
  white-space: nowrap;
}

.business-label {
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
  font-weight: var(--ds-weight-medium);
  color: var(--ds-text-secondary);
}

.business-input {
  width: 100%;
  box-sizing: border-box;
  padding: var(--ds-space-2) var(--ds-space-3);
  border: var(--ds-border-input);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-elevated);
  color: var(--ds-text-primary);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-normal);
  font-family: inherit;
  transition: border-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.business-input:focus {
  outline: none;
  border-color: var(--ds-accent-telegram);
  box-shadow: var(--ds-ring-accent);
}

.business-error-message {
  padding: var(--ds-space-2) var(--ds-space-3);
  border-radius: var(--ds-radius-md);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
  background: var(--ds-surface-danger-subtle);
  color: var(--ds-danger);
}
</style>
