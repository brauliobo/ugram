<script setup>import {getPeerDisplayNameById} from '@helpers/peerDisplayName';
import {computed, onBeforeUnmount, reactive, ref, shallowRef} from 'vue';
import Row from '@/vue/common/layout/Row.vue';
import confirmationPopup, {isConfirmationCanceled} from '@components/confirmationPopup';
import IS_NOTIFICATION_SUPPORTED from '@environment/notificationSupport';
import {getIconContent} from '@components/icon';
import {toastNew} from '@components/toast';
import uiNotificationsManager from '@lib/uiNotificationsManager';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, subscribeToRootScopeEvent} from '@/vue/adapters';
import NotificationRingtonesSection from '@components/vueTabs/NotificationRingtonesSection.vue';
import Select from '@/vue/common/inputs/Select.vue';
import {applyNotificationDraft, applyNotificationSound, applyReactionsDraft, applyStoriesDraft, createInputNotifyPeer, createNotificationDraft, createStoriesDraft, getNotificationSound, hasNotificationDraftChanged, isNotificationScope, isSameNotificationSound, NOTIFICATION_SCOPES, NOTIFICATION_SECTIONS, reactionNotificationsFromValue} from '@components/vueTabs/notificationsSettingsModel';
import backend, {BACKEND_EVENTS} from '@backend';
import {NotifyScopeKind} from '@backend/model';
const props = defineProps({
    tab: {type: Object, required: true}
});
const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();

const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const languageVersion = ref(0);
const permission = ref(IS_NOTIFICATION_SUPPORTED ? Notification.permission : 'denied');
const notifySettings = shallowRef({});
const notifyDrafts = reactive({
    [NotifyScopeKind.USERS]: {enabled: true, showPreviews: true},
    [NotifyScopeKind.CHATS]: {enabled: true, showPreviews: true},
    [NotifyScopeKind.BROADCASTS]: {enabled: true, showPreviews: true}
});
const notifyLoaded = reactive({
    [NotifyScopeKind.USERS]: false,
    [NotifyScopeKind.CHATS]: false,
    [NotifyScopeKind.BROADCASTS]: false
});
const notifyDirty = reactive({
    [NotifyScopeKind.USERS]: false,
    [NotifyScopeKind.CHATS]: false,
    [NotifyScopeKind.BROADCASTS]: false
});
const storiesSettings = ref();
const storiesDraft = reactive({
    enabled: true,
    important: true,
    showSender: true
});
const storiesLoaded = ref(false);
const reactionsSettings = ref();
const reactionsMessages = ref('off');
const reactionsStories = ref('off');
const reactionsPollVotes = ref('off');
const reactionsShowPreviews = ref(true);
const reactionsLoaded = ref(false);
const contactJoined = ref(Boolean(settings.value.notifications.contactJoined));
const initialContactJoined = ref(false);
const contactLoaded = ref(false);
settingsAdapter.subscribe(({settings: nextSettings}) => {
    settings.value = nextSettings;
}, lifecycle);
i18nAdapter.subscribe(() => {
    languageVersion.value += 1;
}, lifecycle);
const isRTL = computed(() => {
    languageVersion.value;
    return i18nAdapter.getSnapshot().isRTL;
});
const notificationsGranted = computed(() => permission.value === 'granted');
const notificationsReady = computed(() => NOTIFICATION_SCOPES.every((scope) => notifyLoaded[scope]) &&
    storiesLoaded.value &&
    reactionsLoaded.value &&
    contactLoaded.value);
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function getChecked(event) {
    return event.currentTarget.checked;
}
function updateSetting(path, value) {
    void settingsAdapter.setPath(path, value);
    settings.value = settingsAdapter.getSnapshot();
}
function setNotificationSetting(key, value) {
    if(key === 'sound' && value && !settings.value.notifications.volume) {
        updateSetting(['notifications', 'volume'], backend.model.localSettings.defaults().notifications.volume);
    }
    updateSetting(['notifications', key], value);
}
function setNotifyDraft(scope, key, value) {
    notifyDirty[scope] = true;
    notifyDrafts[scope][key] = value;
}
function setVolume(event) {
    const input = event.currentTarget;
    const value = +input.valueAsNumber.toFixed(2);
    if(!value) {
        updateSetting(['notifications', 'sound'], false);
    }
    updateSetting(['notifications', 'volume'], value);
}
function testSound() {
    uiNotificationsManager.testSound(settings.value.notifications.volume);
}
function handleSelectNotifySound({scope, sound}) {
    if(!isNotificationScope(scope))
        return;
    const currentSettings = notifySettings.value[scope] || backend.model.notification.toPeerNotifySettings();
    if(isSameNotificationSound(getNotificationSound(currentSettings), sound))
        return;
    const nextSettings = applyNotificationSound(currentSettings, sound);
    const peerSettings = backend.model.notification.toPeerNotifySettings(nextSettings);
    notifySettings.value = Object.assign(Object.assign({}, notifySettings.value), {
        [scope]: peerSettings
    });
    if(scope === NotifyScopeKind.USERS) {
        syncStoriesDraft(peerSettings);
    }
    void backend.account.updateNotifySettings(createInputNotifyPeer(scope), nextSettings);
}
function handleNotificationRowClick(event) {
    if(notificationsGranted.value)
        return;
    event.preventDefault();
    void requestNotificationPermission();
}
async function requestNotificationPermission() {
    if(!IS_NOTIFICATION_SUPPORTED) {
        toastNew({langPackKey: 'Notifications.Restricted'});
        return;
    }
    try {
        const nextPermission = await Notification.requestPermission();
        permission.value = nextPermission;
        if(nextPermission === 'granted') {
            await uiNotificationsManager.onPushConditionsChange();
        }
        else {
            toastNew({langPackKey: 'Notifications.Restricted'});
        }
    }
    catch(_a) {
        toastNew({langPackKey: 'Notifications.Restricted'});
    }
}
function syncNotifyDraft(scope, settingsValue) {
    if(lifecycle.disposed || notifyDirty[scope])
        return;
    const muted = backend.model.notification.isMuted(settingsValue);
    notifyDrafts[scope] = createNotificationDraft(settingsValue, muted);
    notifyLoaded[scope] = true;
}
async function loadNotifySettings(scope) {
    const settingsValue = await backend.account.getNotifySettings(createInputNotifyPeer(scope));
    if(lifecycle.disposed)
        return;
    if(!notifySettings.value[scope]) {
        notifySettings.value = Object.assign(Object.assign({}, notifySettings.value), {[scope]: settingsValue});
    }
    if(scope === NotifyScopeKind.USERS && !storiesSettings.value) {
        syncStoriesDraft(settingsValue);
    }
    syncNotifyDraft(scope, notifySettings.value[scope] || settingsValue);
}
function saveNotifySettings(scope) {
    const settingsValue = notifySettings.value[scope];
    if(!settingsValue || !notifyLoaded[scope])
        return;
    const muted = backend.model.notification.isMuted(settingsValue);
    if(!hasNotificationDraftChanged(settingsValue, notifyDrafts[scope], muted))
        return;
    const nextSettings = applyNotificationDraft(settingsValue, notifyDrafts[scope]);
    const peerSettings = backend.model.notification.toPeerNotifySettings(nextSettings);
    notifyDirty[scope] = false;
    notifySettings.value = Object.assign(Object.assign({}, notifySettings.value), {[scope]: peerSettings});
    if(scope === NotifyScopeKind.USERS) {
        syncStoriesDraft(peerSettings);
    }
    void backend.account.updateNotifySettings(createInputNotifyPeer(scope), nextSettings);
}
function syncStoriesDraft(settingsValue) {
    storiesSettings.value = settingsValue;
    Object.assign(storiesDraft, createStoriesDraft(settingsValue));
    storiesLoaded.value = true;
}
function saveStoriesSettings() {
    const settingsValue = storiesSettings.value;
    if(!settingsValue)
        return;
    const nextSettings = applyStoriesDraft(settingsValue, storiesDraft);
    const nextDetails = backend.model.notification.details(nextSettings);
    const prevDetails = backend.model.notification.details(settingsValue);
    if(nextDetails?.storiesMuted === prevDetails?.storiesMuted &&
        !!nextDetails?.storiesHideSender === !!prevDetails?.storiesHideSender) {
        return;
    }
    const peerSettings = backend.model.notification.toPeerNotifySettings(nextSettings);
    storiesSettings.value = peerSettings;
    notifySettings.value = Object.assign(Object.assign({}, notifySettings.value), {[NotifyScopeKind.USERS]: peerSettings});
    void backend.account.updateNotifySettings(createInputNotifyPeer(NotifyScopeKind.USERS), nextSettings);
}
function setStoriesSetting(key, value) {
    storiesDraft[key] = value;
    saveStoriesSettings();
}
function syncReactions(settingsValue) {
    const reactionDetails = backend.model.notification.reactionDetails(settingsValue);
    reactionsSettings.value = settingsValue;
    reactionsMessages.value = reactionNotificationsFromValue(reactionDetails?.messagesFrom);
    reactionsStories.value = reactionNotificationsFromValue(reactionDetails?.storiesFrom);
    reactionsPollVotes.value = reactionNotificationsFromValue(reactionDetails?.pollVotesFrom);
    reactionsShowPreviews.value = reactionDetails?.showPreviews;
    reactionsLoaded.value = true;
}
function saveReactionsSettings() {
    const settingsValue = reactionsSettings.value;
    if(!settingsValue)
        return;
    const nextSettings = applyReactionsDraft(settingsValue, reactionsMessages.value, reactionsStories.value, reactionsPollVotes.value, reactionsShowPreviews.value);
    reactionsSettings.value = nextSettings;
    void backend.account.setReactionsNotifySettings(nextSettings).then((savedSettings) => {
        if(!lifecycle.disposed)
            syncReactions(savedSettings);
    });
}
function setReactionCategory(category, enabled) {
    const value = enabled ? 'contacts' : 'off';
    if(category === 'messages')
        reactionsMessages.value = value;
    else if(category === 'stories')
        reactionsStories.value = value;
    else
        reactionsPollVotes.value = value;
    saveReactionsSettings();
}
function setReactionSource(category, value) {
    if(category === 'messages')
        reactionsMessages.value = value;
    else if(category === 'stories')
        reactionsStories.value = value;
    else
        reactionsPollVotes.value = value;
    saveReactionsSettings();
}
const reactionSourceOptions = computed(() => [
    {value: 'contacts', label: t('ReactionsNotifyContacts')},
    {value: 'all', label: t('ReactionsNotifyEveryone')}
]);
async function loadReactionsSettings() {
    const settingsValue = await backend.account.getReactionsNotifySettings();
    if(!lifecycle.disposed)
        syncReactions(settingsValue);
}
async function loadContactSetting() {
    const enabled = await backend.account.getContactJoinedNotify();
    if(lifecycle.disposed)
        return;
    initialContactJoined.value = enabled;
    contactJoined.value = Boolean(settings.value.notifications.contactJoined);
    contactLoaded.value = true;
}
function setContactJoined(value) {
    contactJoined.value = value;
    setNotificationSetting('contactJoined', value);
}
function saveContactSetting() {
    if(contactLoaded.value && contactJoined.value !== initialContactJoined.value) {
        void backend.account.setContactSignUpNotification(!contactJoined.value);
    }
}
subscribeToRootScopeEvent(BACKEND_EVENTS.NOTIFY_SETTINGS, (update) => {
    const scope = backend.model.notification.notifyScopeKind(update.peer);
    if(!isNotificationScope(scope))
        return;
    const settingsValue = backend.model.notification.notifySettings(update);
    notifySettings.value = Object.assign(Object.assign({}, notifySettings.value), {[scope]: settingsValue});
    syncNotifyDraft(scope, settingsValue);
    if(scope === NotifyScopeKind.USERS)
        syncStoriesDraft(settingsValue);
}, lifecycle);
const exceptions = shallowRef();
const exceptionsFailed = ref(false);
const resetting = ref(false);
function loadSettings() {
  return Promise.all([
    ...NOTIFICATION_SCOPES.map(loadNotifySettings),
    loadReactionsSettings(),
    loadContactSetting()
  ]);
}
async function resetNotifications() {
  try {
    await confirmationPopup({
      titleLangKey: 'ResetAllNotifications',
      descriptionLangKey: 'ResetNotificationsAlert',
      button: {langKey: 'Reset', isDanger: true}
    });
    resetting.value = true;
    await backend.account.resetNotifications();
    for(const scope of NOTIFICATION_SCOPES) notifyDirty[scope] = false;
    notifySettings.value = {};
    storiesSettings.value = undefined;
    await loadSettings();
    exceptionsFailed.value = false;
    exceptions.value = [];
  } catch(error) {
    if(!isConfirmationCanceled(error)) toastNew({langPackKey: 'Error.AnError'});
  } finally {
    resetting.value = false;
  }
}
void loadSettings();
if(backend.supports('account.notificationsExtra')) {
  backend.account.getNotificationExceptions().then((items) => {
    exceptions.value = items;
  }, () => { exceptionsFailed.value = true; });
}
onBeforeUnmount(() => {
    NOTIFICATION_SCOPES.forEach((scope) => {
        saveNotifySettings(scope);
    });
    saveContactSetting();
    props.tab.setConfirmationGuard();
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.notifications-settings(data-testid="notifications-settings" :dir="isRTL ? 'rtl' : 'ltr'" :aria-busy="!notificationsReady" :data-ready="notificationsReady ? 'true' : 'false'")
  .sidebar-left-section-container(data-testid="notifications-web")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Notifications.Web') }}
          label.row.no-subtitle.row-clickable.hover-effect(:class="{'is-fake-disabled': !notificationsGranted}" @click="handleNotificationRowClick")
            .row-title-row.row-row
              .row-title {{ t('Notifications.Show') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-desktop" :checked="notificationsGranted && settings.notifications.desktop" :disabled="!notificationsGranted" :aria-label="t('Notifications.Show')" @change="setNotificationSetting('desktop', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect(:class="{'is-fake-disabled': !notificationsGranted}" @click="handleNotificationRowClick")
            .row-title-row.row-row
              .row-title {{ t('Notifications.Offline') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-push" :checked="notificationsGranted && settings.notifications.push" :disabled="!notificationsGranted" :aria-label="t('Notifications.Offline')" @change="setNotificationSetting('push', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect(:class="{'is-fake-disabled': !notificationsGranted}" @click="handleNotificationRowClick")
            .row-title-row.row-row
              .row-title {{ t('MultiAccount.AllAccounts') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-all-accounts" :checked="notificationsGranted && settings.notifyAllAccounts" :disabled="!notificationsGranted" :aria-label="t('MultiAccount.AllAccounts')" @change="updateSetting(['notifyAllAccounts'], getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content {{ t(notificationsGranted ? 'MultiAccount.ShowNotificationsFromCaption' : 'Notifications.Default') }}
    button.btn-primary.primary.btn-transparent(type="button" data-testid="notifications-enable" v-if="!notificationsGranted" @click="requestNotificationPermission")
      span.tgico.button-icon.unmute(v-html="getIconContent('unmute')")
      | {{ t('Notifications.Enable') }}

  .sidebar-left-section-container(data-testid="notifications-sound")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Notifications.Sound.Section') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Notifications.Sound') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-sound-toggle" :checked="settings.notifications.sound" :aria-label="t('Notifications.Sound')" @change="setNotificationSetting('sound', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          .range-setting-selector(data-testid="notifications-volume")
            .range-setting-selector-details
              .range-setting-selector-name {{ t('Notifications.Sound.Volume') }}
              .range-setting-selector-value {{ Math.floor(settings.notifications.volume * 100) }}%
            .progress-line
              .progress-line__filled(:style="{width: settings.notifications.volume * 100 + '%'}")
              input.progress-line__seek(type="range" min="0" max="1" step="0.01" data-testid="notifications-volume-input" :value="settings.notifications.volume" :aria-label="t('Notifications.Sound.Volume')" @input="setVolume($event)" @mouseup="testSound" @touchend="testSound")
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('Notifications.Sound.Caption') }}

  NotificationRingtonesSection(
    :notify-settings="notifySettings"
    :volume="settings.notifications.volume"
    @select-sound="handleSelectNotifySound"
  )

  .sidebar-left-section-container(data-testid="notifications-sound-effects")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Notifications.Sound.Effects') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Notifications.Sound.Sent') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-sent-message-sound" :checked="settings.notifications.sentMessageSound" :aria-label="t('Notifications.Sound.Sent')" @change="setNotificationSetting('sentMessageSound', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle

  template(v-for="section in NOTIFICATION_SECTIONS" :key="section.scope")
    .sidebar-left-section-container(:data-testid="'notifications-' + section.scope")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t(section.name) }}
            label.row.no-subtitle.row-clickable.hover-effect
              .row-title-row.row-row
                .row-title {{ t(section.typeText) }}
                .row-title.row-title-right
                  label.checkbox-field.checkbox-field-toggle
                    input.checkbox-field-input(type="checkbox" :data-testid="'notifications-' + section.scope + '-enabled'" :checked="notifyDrafts[section.scope].enabled" :aria-label="t(section.typeText)" @change="setNotifyDraft(section.scope, 'enabled', getChecked($event))")
                    .checkbox-toggle
                      .checkbox-toggle-circle
            label.row.no-subtitle.row-clickable.hover-effect
              .row-title-row.row-row
                .row-title {{ t('MessagePreview') }}
                .row-title.row-title-right
                  label.checkbox-field.checkbox-field-toggle
                    input.checkbox-field-input(type="checkbox" :data-testid="'notifications-' + section.scope + '-preview'" :checked="notifyDrafts[section.scope].showPreviews" :aria-label="t('MessagePreview')" @change="setNotifyDraft(section.scope, 'showPreviews', getChecked($event))")
                    .checkbox-toggle
                      .checkbox-toggle-circle

  .sidebar-left-section-container(data-testid="notifications-stories")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Stories') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('NotificationsStoriesGlobal') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-stories-enabled" :checked="storiesDraft.enabled" :aria-label="t('NotificationsStoriesGlobal')" @change="setStoriesSetting('enabled', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect(v-if="!storiesDraft.enabled")
            .row-title-row.row-row
              .row-title {{ t('NotificationsStoriesImportant') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-stories-important" :checked="storiesDraft.important" :aria-label="t('NotificationsStoriesImportant')" @change="setStoriesSetting('important', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect(v-if="storiesDraft.enabled || storiesDraft.important")
            .row-title-row.row-row
              .row-title {{ t('NotificationsStoriesDisplayAuthor') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-stories-show-sender" :checked="storiesDraft.showSender" :aria-label="t('NotificationsStoriesDisplayAuthor')" @change="setStoriesSetting('showSender', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content(v-if="!storiesDraft.enabled") {{ t('NotificationsStoriesImportantInfo') }}

  .sidebar-left-section-container(data-testid="notifications-reactions")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Reactions') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('ReactionsNotifyMessages') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-reactions-messages" :checked="reactionsMessages !== 'off'" :aria-label="t('ReactionsNotifyMessages')" @change="setReactionCategory('messages', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect(v-if="reactionsMessages !== 'off'")
            .row-title-row.row-row
              .row-title {{ t('ReactionsNotifyFrom') }}
              .row-title.row-title-right
                Select(
                  select-test-id="notifications-reactions-messages-from"
                  :model-value="reactionsMessages"
                  :options="reactionSourceOptions"
                  :aria-label="t('ReactionsNotifyFrom')"
                  variant="inline"
                  compact
                  @change="setReactionSource('messages', $event)"
                )
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('ReactionsNotifyStories') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-reactions-stories" :checked="reactionsStories !== 'off'" :aria-label="t('ReactionsNotifyStories')" @change="setReactionCategory('stories', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect(v-if="reactionsStories !== 'off'")
            .row-title-row.row-row
              .row-title {{ t('ReactionsNotifyFrom') }}
              .row-title.row-title-right
                Select(
                  select-test-id="notifications-reactions-stories-from"
                  :model-value="reactionsStories"
                  :options="reactionSourceOptions"
                  :aria-label="t('ReactionsNotifyFrom')"
                  variant="inline"
                  compact
                  @change="setReactionSource('stories', $event)"
                )
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('ReactionsNotifyPollVotes') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-reactions-poll-votes" :checked="reactionsPollVotes !== 'off'" :aria-label="t('ReactionsNotifyPollVotes')" @change="setReactionCategory('pollVotes', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect(v-if="reactionsPollVotes !== 'off'")
            .row-title-row.row-row
              .row-title {{ t('ReactionsNotifyFrom') }}
              .row-title.row-title-right
                Select(
                  select-test-id="notifications-reactions-poll-votes-from"
                  :model-value="reactionsPollVotes"
                  :options="reactionSourceOptions"
                  :aria-label="t('ReactionsNotifyFrom')"
                  variant="inline"
                  compact
                  @change="setReactionSource('pollVotes', $event)"
                )
          label.row.no-subtitle.row-clickable.hover-effect(v-if="reactionsMessages !== 'off' || reactionsStories !== 'off' || reactionsPollVotes !== 'off'")
            .row-title-row.row-row
              .row-title {{ t('NotificationsStoriesDisplayAuthor') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-reactions-previews" :checked="reactionsShowPreviews" :aria-label="t('NotificationsStoriesDisplayAuthor')" @change="reactionsShowPreviews = getChecked($event); saveReactionsSettings()")
                  .checkbox-toggle
                    .checkbox-toggle-circle

  .sidebar-left-section-container(data-testid="notifications-other")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('NotificationsOther') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('PinnedMessages') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-pinned-messages" :checked="!!settings.notifications.pinnedMessages" :aria-label="t('PinnedMessages')" @change="setNotificationSetting('pinnedMessages', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('ContactJoined') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-contact-joined" :checked="contactJoined" :aria-label="t('ContactJoined')" @change="setContactJoined(getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          template(v-if="backend.supports('account.notificationsExtra')")
            .sidebar-left-h2.sidebar-left-section-name {{ t('Exceptions') }}
            Row(v-if="exceptionsFailed" :title="t('Error.AnError')")
            Row(v-else-if="!exceptions" :title="t('Loading')")
            Row(v-else-if="!exceptions.length" :title="t('Permissions.NoExceptions')")
            Row(v-for="item in exceptions" :key="item.peerId" test-id="notify-exception" :title="getPeerDisplayNameById(item.peerId)" :value="t(item.muted ? 'NotificationsMuted' : 'NotificationsUnmuted')")
            Row(clickable danger test-id="reset-notifications" :disabled="!notificationsReady || (!exceptions && !exceptionsFailed) || resetting" :title="t('ResetAllNotifications')" @click="resetNotifications")
</template>
