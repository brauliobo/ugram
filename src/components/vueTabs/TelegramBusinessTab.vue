<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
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
import styles from '@components/vueTabs/business/businessTabs.module.scss';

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

function onRowKeydown(event, id) {
  if(event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  openSection(id);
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
div(:class="styles.tabRoot" data-testid="telegram-business-tab")
  div(:class="styles.heroCard" data-testid="telegram-business-hero")
    div(:class="styles.heroEmblem")
      span.tgico {{ getIconContent('star') }}
    div(:class="styles.heroTitle") Telegram Business
    div(:class="styles.heroSubtitle") Manage business hours, location, quick replies, automated messages, chat links, and chatbots.

  div(v-if="loadError" :class="styles.errorMessage" data-testid="telegram-business-error") {{ t('ChatAutomation.LoadFailed') }}

  .sidebar-left-section-container(data-testid="telegram-business-sections")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .row.row-with-padding.row-with-icon.row-clickable.hover-effect(
            v-for="row in hubRows"
            :key="row.id"
            :data-testid="row.testId"
            role="button"
            tabindex="0"
            @click="openSection(row.id)"
            @keydown="onRowKeydown($event, row.id)"
          )
            .row-title-row.row-row
              .row-title {{ row.label }}
              .row-title.row-title-right.row-title-right-secondary(:data-testid="row.testId + '-value'") {{ row.value }}
            .row-subtitle-row.row-row
              .row-subtitle {{ row.subtitle }}
            span.row-icon.tgico(:class="[row.icon, styles.hubRowIcon]") {{ getIconContent(row.icon) }}

  .sidebar-left-section-container(data-testid="telegram-business-intro-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div(:class="styles.sectionHeader") Start Page
          div(:class="styles.sectionBody")
            div(:class="styles.fieldGroup")
              label(:class="styles.label" for="business-intro-title") {{ t('Rank.Label') }}
              input#business-intro-title(
                type="text"
                :class="styles.input"
                :value="introTitle"
                placeholder="Welcome title for empty chats"
                data-testid="business-intro-title"
                @input="introTitle = $event.target.value"
              )
            div(:class="styles.fieldGroup")
              label(:class="styles.label" for="business-intro-description") {{ t('DescriptionPlaceholder') }}
              textarea#business-intro-description(
                :class="styles.textarea"
                :value="introDescription"
                placeholder="Short message shown before customers write"
                data-testid="business-intro-description"
                @input="introDescription = $event.target.value"
              )
            div(:class="styles.actionsRow")
              button(
                type="button"
                :class="styles.primaryBtn"
                :disabled="savingIntro"
                data-testid="business-intro-save"
                @click="saveIntro"
              ) {{ t('Save') }}
</template>
