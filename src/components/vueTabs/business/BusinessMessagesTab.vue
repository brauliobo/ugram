<script setup vapor>
import {onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {toastNew} from '@components/toast';
import rootScope from '@lib/rootScope';
import {
  createAdapterLifecycle,
  createI18nAdapter,
  createManagerAccess
} from '@/vue/adapters';
import {
  AWAY_SCHEDULE_TYPES,
  NO_ACTIVITY_DAYS_OPTIONS,
  buildAwayMessage,
  buildGreetingMessage,
  normalizeQuickRepliesResult,
  parseAwayMessage,
  parseGreetingMessage
} from '@components/vueTabs/business/businessModel';
import styles from '@components/vueTabs/business/businessTabs.module.scss';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: false},
  managers: {type: Object, required: false}
});

const managerAccess = props.managers ? undefined : createManagerAccess(props.tab?.managers);
const businessManager = props.managers?.appBusinessManager || managerAccess.get('appBusinessManager');
const profileManager = props.managers?.appProfileManager || managerAccess.get('appProfileManager');

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);

const activeMode = ref('greeting');
const shortcuts = shallowRef([]);
const savingGreeting = ref(false);
const savingAway = ref(false);
const errorText = ref('');
const savedNotice = ref('');

const greetingState = ref(parseGreetingMessage(props.payload?.greeting));
const awayState = ref(parseAwayMessage(props.payload?.away));

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function updateGreetingField(field, value) {
  greetingState.value = {...greetingState.value, [field]: value};
}

function updateGreetingRecipient(field, value) {
  greetingState.value = {
    ...greetingState.value,
    recipients: {...greetingState.value.recipients, [field]: value}
  };
}

function updateAwayField(field, value) {
  awayState.value = {...awayState.value, [field]: value};
}

function updateAwayRecipient(field, value) {
  awayState.value = {
    ...awayState.value,
    recipients: {...awayState.value.recipients, [field]: value}
  };
}

async function saveGreeting() {
  if(!businessManager?.updateBusinessGreetingMessage || savingGreeting.value) return;
  const payload = buildGreetingMessage(greetingState.value);
  if(payload === null) {
    errorText.value = 'Select a quick reply shortcut for the greeting message.';
    return;
  }
  errorText.value = '';
  savedNotice.value = '';
  savingGreeting.value = true;
  try {
    await businessManager.updateBusinessGreetingMessage(payload);
    if(!lifecycle.disposed) {
      savedNotice.value = 'greeting';
      toastNew({langPackKey: 'Saved'});
    }
  } finally {
    if(!lifecycle.disposed) {
      savingGreeting.value = false;
    }
  }
}

async function saveAway() {
  if(!businessManager?.updateBusinessAwayMessage || savingAway.value) return;
  const payload = buildAwayMessage(awayState.value);
  if(payload === null) {
    errorText.value = 'Select a quick reply shortcut for the away message.';
    return;
  }
  errorText.value = '';
  savedNotice.value = '';
  savingAway.value = true;
  try {
    await businessManager.updateBusinessAwayMessage(payload);
    if(!lifecycle.disposed) {
      savedNotice.value = 'away';
      toastNew({langPackKey: 'Saved'});
    }
  } finally {
    if(!lifecycle.disposed) {
      savingAway.value = false;
    }
  }
}

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

onMounted(async() => {
  const myId = rootScope.myId;
  const userId = typeof myId?.toUserId === 'function' ? myId.toUserId() : myId;
  const [repliesRes, fullRes] = await Promise.all([
    businessManager?.getQuickReplies ? businessManager.getQuickReplies().catch(() => []) : Promise.resolve([]),
    (!props.payload?.greeting && !props.payload?.away && profileManager?.getProfile) ?
      profileManager.getProfile(userId).catch(() => ({})) :
      Promise.resolve(undefined)
  ]);
  if(lifecycle.disposed) return;

  shortcuts.value = normalizeQuickRepliesResult(repliesRes).replies;
  if(fullRes?.business_greeting_message) {
    greetingState.value = parseGreetingMessage(fullRes.business_greeting_message);
  }
  if(fullRes?.business_away_message) {
    awayState.value = parseAwayMessage(fullRes.business_away_message);
  }
  if(!greetingState.value.shortcutId && shortcuts.value.length) {
    updateGreetingField('shortcutId', String(shortcuts.value[0].shortcut_id));
  }
  if(!awayState.value.shortcutId && shortcuts.value.length) {
    updateAwayField('shortcutId', String(shortcuts.value[0].shortcut_id));
  }
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
div(:class="styles.tabRoot" data-testid="business-messages-tab")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div(:class="styles.sectionBody")
            div(:class="styles.segmentTabs" role="tablist")
              button(
                type="button"
                role="tab"
                :aria-selected="activeMode === 'greeting'"
                :class="[styles.segmentTab, activeMode === 'greeting' && styles.segmentTabActive]"
                data-testid="business-messages-tab-greeting"
                @click="activeMode = 'greeting'"
              ) Greeting Message
              button(
                type="button"
                role="tab"
                :aria-selected="activeMode === 'away'"
                :class="[styles.segmentTab, activeMode === 'away' && styles.segmentTabActive]"
                data-testid="business-messages-tab-away"
                @click="activeMode = 'away'"
              ) Away Message

  div(v-if="errorText" :class="styles.errorMessage" data-testid="business-messages-error") {{ errorText }}

  .sidebar-left-section-container(v-if="activeMode === 'greeting'" data-testid="business-greeting-panel")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div(:class="styles.sectionHeader") Greeting Message
          div(:class="styles.sectionBody")
            label(:class="styles.toggleRow")
              span(:class="styles.toggleLabel") Send greeting message
              input(
                type="checkbox"
                :checked="greetingState.enabled"
                data-testid="business-greeting-enabled"
                @change="updateGreetingField('enabled', $event.target.checked)"
              )

            template(v-if="greetingState.enabled")
              div(:class="styles.fieldGroup")
                label(:class="styles.label" for="greeting-shortcut") Quick Reply Shortcut
                select#greeting-shortcut(
                  v-if="shortcuts.length"
                  :class="styles.select"
                  :value="greetingState.shortcutId"
                  data-testid="business-greeting-shortcut"
                  @change="updateGreetingField('shortcutId', $event.target.value)"
                )
                  option(v-for="item in shortcuts" :key="item.shortcut_id" :value="String(item.shortcut_id)") /{{ item.shortcut }}
                input#greeting-shortcut(
                  v-else
                  type="number"
                  min="1"
                  :class="styles.input"
                  :value="greetingState.shortcutId"
                  placeholder="Shortcut ID"
                  data-testid="business-greeting-shortcut"
                  @input="updateGreetingField('shortcutId', $event.target.value)"
                )

              div(:class="styles.fieldGroup")
                label(:class="styles.label" for="greeting-inactivity") Inactivity period
                select#greeting-inactivity(
                  :class="styles.select"
                  :value="String(greetingState.noActivityDays)"
                  data-testid="business-greeting-days"
                  @change="updateGreetingField('noActivityDays', Number($event.target.value))"
                )
                  option(v-for="daysCount in NO_ACTIVITY_DAYS_OPTIONS" :key="daysCount" :value="String(daysCount)") {{ t('Days', [daysCount]) }}

              div(:class="styles.fieldGroup")
                label(:class="styles.toggleRow")
                  span(:class="styles.toggleLabel") {{ t('ChatAutomation.NewChats') }}
                  input(
                    type="checkbox"
                    :checked="greetingState.recipients.newChats"
                    data-testid="business-greeting-new-chats"
                    @change="updateGreetingRecipient('newChats', $event.target.checked)"
                  )
                label(:class="styles.toggleRow")
                  span(:class="styles.toggleLabel") {{ t('ChatAutomation.ExistingChats') }}
                  input(
                    type="checkbox"
                    :checked="greetingState.recipients.existingChats"
                    data-testid="business-greeting-existing-chats"
                    @change="updateGreetingRecipient('existingChats', $event.target.checked)"
                  )
                label(:class="styles.toggleRow")
                  span(:class="styles.toggleLabel") {{ t('ChatAutomation.Contacts') }}
                  input(
                    type="checkbox"
                    :checked="greetingState.recipients.contacts"
                    data-testid="business-greeting-contacts"
                    @change="updateGreetingRecipient('contacts', $event.target.checked)"
                  )
                label(:class="styles.toggleRow")
                  span(:class="styles.toggleLabel") {{ t('ChatAutomation.NonContacts') }}
                  input(
                    type="checkbox"
                    :checked="greetingState.recipients.nonContacts"
                    data-testid="business-greeting-non-contacts"
                    @change="updateGreetingRecipient('nonContacts', $event.target.checked)"
                  )

            div(v-if="savedNotice === 'greeting'" :class="styles.statusMessage" data-testid="business-greeting-saved") {{ t('Saved') }}
            div(:class="styles.actionsRow")
              button(
                type="button"
                :class="styles.primaryBtn"
                :disabled="savingGreeting"
                data-testid="business-greeting-save"
                @click="saveGreeting"
              ) {{ t('Save') }}

  .sidebar-left-section-container(v-else data-testid="business-away-panel")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div(:class="styles.sectionHeader") Away Message
          div(:class="styles.sectionBody")
            label(:class="styles.toggleRow")
              span(:class="styles.toggleLabel") Send away message
              input(
                type="checkbox"
                :checked="awayState.enabled"
                data-testid="business-away-enabled"
                @change="updateAwayField('enabled', $event.target.checked)"
              )

            template(v-if="awayState.enabled")
              div(:class="styles.fieldGroup")
                label(:class="styles.label" for="away-shortcut") Quick Reply Shortcut
                select#away-shortcut(
                  v-if="shortcuts.length"
                  :class="styles.select"
                  :value="awayState.shortcutId"
                  data-testid="business-away-shortcut"
                  @change="updateAwayField('shortcutId', $event.target.value)"
                )
                  option(v-for="item in shortcuts" :key="item.shortcut_id" :value="String(item.shortcut_id)") /{{ item.shortcut }}
                input#away-shortcut(
                  v-else
                  type="number"
                  min="1"
                  :class="styles.input"
                  :value="awayState.shortcutId"
                  placeholder="Shortcut ID"
                  data-testid="business-away-shortcut"
                  @input="updateAwayField('shortcutId', $event.target.value)"
                )

              div(:class="styles.fieldGroup")
                label(:class="styles.label" for="away-schedule") Schedule
                select#away-schedule(
                  :class="styles.select"
                  :value="awayState.scheduleType"
                  data-testid="business-away-schedule"
                  @change="updateAwayField('scheduleType', $event.target.value)"
                )
                  option(v-for="opt in AWAY_SCHEDULE_TYPES" :key="opt.value" :value="opt.value") {{ opt.label }}

              div(v-if="awayState.scheduleType === 'custom'" :class="styles.fieldRow")
                div(:class="[styles.fieldGroup, styles.fieldHalf]")
                  label(:class="styles.label" for="away-start") Start
                  input#away-start(
                    type="datetime-local"
                    :class="styles.input"
                    :value="awayState.startDate"
                    data-testid="business-away-start"
                    @input="updateAwayField('startDate', $event.target.value)"
                  )
                div(:class="[styles.fieldGroup, styles.fieldHalf]")
                  label(:class="styles.label" for="away-end") End
                  input#away-end(
                    type="datetime-local"
                    :class="styles.input"
                    :value="awayState.endDate"
                    data-testid="business-away-end"
                    @input="updateAwayField('endDate', $event.target.value)"
                  )

              label(:class="styles.toggleRow")
                span(:class="styles.toggleLabel") Only when offline
                input(
                  type="checkbox"
                  :checked="awayState.offlineOnly"
                  data-testid="business-away-offline-only"
                  @change="updateAwayField('offlineOnly', $event.target.checked)"
                )

              div(:class="styles.fieldGroup")
                label(:class="styles.toggleRow")
                  span(:class="styles.toggleLabel") {{ t('ChatAutomation.ExistingChats') }}
                  input(
                    type="checkbox"
                    :checked="awayState.recipients.existingChats"
                    data-testid="business-away-existing-chats"
                    @change="updateAwayRecipient('existingChats', $event.target.checked)"
                  )
                label(:class="styles.toggleRow")
                  span(:class="styles.toggleLabel") {{ t('ChatAutomation.NewChats') }}
                  input(
                    type="checkbox"
                    :checked="awayState.recipients.newChats"
                    data-testid="business-away-new-chats"
                    @change="updateAwayRecipient('newChats', $event.target.checked)"
                  )
                label(:class="styles.toggleRow")
                  span(:class="styles.toggleLabel") {{ t('ChatAutomation.Contacts') }}
                  input(
                    type="checkbox"
                    :checked="awayState.recipients.contacts"
                    data-testid="business-away-contacts"
                    @change="updateAwayRecipient('contacts', $event.target.checked)"
                  )
                label(:class="styles.toggleRow")
                  span(:class="styles.toggleLabel") {{ t('ChatAutomation.NonContacts') }}
                  input(
                    type="checkbox"
                    :checked="awayState.recipients.nonContacts"
                    data-testid="business-away-non-contacts"
                    @change="updateAwayRecipient('nonContacts', $event.target.checked)"
                  )

            div(v-if="savedNotice === 'away'" :class="styles.statusMessage" data-testid="business-away-saved") {{ t('Saved') }}
            div(:class="styles.actionsRow")
              button(
                type="button"
                :class="styles.primaryBtn"
                :disabled="savingAway"
                data-testid="business-away-save"
                @click="saveAway"
              ) {{ t('Save') }}
</template>
