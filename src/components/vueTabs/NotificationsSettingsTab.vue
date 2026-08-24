<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, reactive, ref, shallowRef } from 'vue';
import { SETTINGS_INIT } from '@config/state';
import convertKeyToInputKey from '@helpers/string/convertKeyToInputKey';
import IS_NOTIFICATION_SUPPORTED from '@environment/notificationSupport';
import { getIconContent } from '@components/icon';
import { toastNew } from '@components/toast';
import uiNotificationsManager from '@lib/uiNotificationsManager';
import { createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, createManagerAccess, subscribeToRootScopeEvent } from '@/vue/adapters';
import { applyNotificationDraft, applyReactionsDraft, applyStoriesDraft, createInputNotifyPeer, createNotificationDraft, createStoriesDraft, hasNotificationDraftChanged, isNotificationInputKey, NOTIFICATION_INPUT_KEYS, NOTIFICATION_SECTIONS, reactionNotificationsFromValue } from '@components/vueTabs/notificationsSettingsModel';
const props = defineProps({
    tab: { type: Object, required: true }
});
const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const notificationsManager = managerAccess.get('appNotificationsManager');
const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const languageVersion = ref(0);
const permission = ref(IS_NOTIFICATION_SUPPORTED ? Notification.permission : 'denied');
const notifySettings = shallowRef({});
const notifyDrafts = reactive({
    inputNotifyUsers: { enabled: true, showPreviews: true },
    inputNotifyChats: { enabled: true, showPreviews: true },
    inputNotifyBroadcasts: { enabled: true, showPreviews: true }
});
const notifyLoaded = reactive({
    inputNotifyUsers: false,
    inputNotifyChats: false,
    inputNotifyBroadcasts: false
});
const notifyLoadTokens = {
    inputNotifyUsers: 0,
    inputNotifyChats: 0,
    inputNotifyBroadcasts: 0
};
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
const reactionsShowPreviews = ref(true);
const reactionsLoaded = ref(false);
const contactJoined = ref(true);
const initialContactJoined = ref(true);
const contactLoaded = ref(false);
settingsAdapter.subscribe(({ settings: nextSettings }) => {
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
const notificationsReady = computed(() => NOTIFICATION_INPUT_KEYS.every((inputKey) => notifyLoaded[inputKey]) &&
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
    if (key === 'sound' && value && !settings.value.notifications.volume) {
        updateSetting(['notifications', 'volume'], SETTINGS_INIT.notifications.volume);
    }
    updateSetting(['notifications', key], value);
}
function setNotifyDraft(inputKey, key, value) {
    notifyDrafts[inputKey][key] = value;
}
function setVolume(event) {
    const input = event.currentTarget;
    const value = +input.valueAsNumber.toFixed(2);
    if (!value) {
        updateSetting(['notifications', 'sound'], false);
    }
    updateSetting(['notifications', 'volume'], value);
}
function testSound() {
    uiNotificationsManager.testSound(settings.value.notifications.volume);
}
function handleNotificationRowClick(event) {
    if (notificationsGranted.value)
        return;
    event.preventDefault();
    void requestNotificationPermission();
}
function requestNotificationPermission() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!IS_NOTIFICATION_SUPPORTED) {
            toastNew({ langPackKey: 'Notifications.Restricted' });
            return;
        }
        try {
            const nextPermission = yield Notification.requestPermission();
            permission.value = nextPermission;
            if (nextPermission === 'granted') {
                yield uiNotificationsManager.onPushConditionsChange();
            }
            else {
                toastNew({ langPackKey: 'Notifications.Restricted' });
            }
        }
        catch (_a) {
            toastNew({ langPackKey: 'Notifications.Restricted' });
        }
    });
}
function syncNotifyDraft(inputKey, settingsValue) {
    return __awaiter(this, void 0, void 0, function* () {
        const token = ++notifyLoadTokens[inputKey];
        const muted = yield notificationsManager.isMuted(settingsValue);
        if (lifecycle.disposed || token !== notifyLoadTokens[inputKey])
            return;
        notifyDrafts[inputKey] = createNotificationDraft(settingsValue, muted);
        notifyLoaded[inputKey] = true;
    });
}
function loadNotifySettings(inputKey) {
    return __awaiter(this, void 0, void 0, function* () {
        const settingsValue = yield notificationsManager.getNotifySettings(createInputNotifyPeer(inputKey));
        if (lifecycle.disposed)
            return;
        if (!notifySettings.value[inputKey]) {
            notifySettings.value = Object.assign(Object.assign({}, notifySettings.value), { [inputKey]: settingsValue });
        }
        if (inputKey === 'inputNotifyUsers' && !storiesSettings.value) {
            storiesSettings.value = settingsValue;
            Object.assign(storiesDraft, createStoriesDraft(settingsValue));
            storiesLoaded.value = true;
        }
        yield syncNotifyDraft(inputKey, notifySettings.value[inputKey] || settingsValue);
    });
}
function saveNotifySettings(inputKey) {
    return __awaiter(this, void 0, void 0, function* () {
        const settingsValue = notifySettings.value[inputKey];
        if (!settingsValue || !notifyLoaded[inputKey])
            return;
        const muted = yield notificationsManager.isMuted(settingsValue);
        if (!hasNotificationDraftChanged(settingsValue, notifyDrafts[inputKey], muted))
            return;
        const nextSettings = applyNotificationDraft(settingsValue, notifyDrafts[inputKey]);
        notifySettings.value = Object.assign(Object.assign({}, notifySettings.value), { [inputKey]: Object.assign(Object.assign({}, nextSettings), { _: 'peerNotifySettings' }) });
        void notificationsManager.updateNotifySettings(createInputNotifyPeer(inputKey), nextSettings);
    });
}
function syncStoriesDraft(settingsValue) {
    storiesSettings.value = settingsValue;
    Object.assign(storiesDraft, createStoriesDraft(settingsValue));
    storiesLoaded.value = true;
}
function saveStoriesSettings() {
    const settingsValue = storiesSettings.value;
    if (!settingsValue)
        return;
    const nextSettings = applyStoriesDraft(settingsValue, storiesDraft);
    if (nextSettings.stories_muted === settingsValue.stories_muted &&
        !!nextSettings.stories_hide_sender === !!settingsValue.stories_hide_sender) {
        return;
    }
    storiesSettings.value = Object.assign(Object.assign({}, nextSettings), { _: 'peerNotifySettings' });
    void notificationsManager.updateNotifySettings(createInputNotifyPeer('inputNotifyUsers'), nextSettings);
    void notificationsManager.generateLocalNotifySettingsUpdate(createInputNotifyPeer('inputNotifyUsers'), nextSettings);
}
function setStoriesSetting(key, value) {
    storiesDraft[key] = value;
    saveStoriesSettings();
}
function syncReactions(settingsValue) {
    reactionsSettings.value = settingsValue;
    reactionsMessages.value = reactionNotificationsFromValue(settingsValue.messages_notify_from);
    reactionsStories.value = reactionNotificationsFromValue(settingsValue.stories_notify_from);
    reactionsShowPreviews.value = settingsValue.show_previews;
    reactionsLoaded.value = true;
}
function saveReactionsSettings() {
    const settingsValue = reactionsSettings.value;
    if (!settingsValue)
        return;
    const nextSettings = applyReactionsDraft(settingsValue, reactionsMessages.value, reactionsStories.value, reactionsShowPreviews.value);
    reactionsSettings.value = nextSettings;
    void notificationsManager.setReactionsNotifySettings(nextSettings).then((savedSettings) => {
        if (!lifecycle.disposed)
            syncReactions(savedSettings);
    });
}
function setReactionCategory(category, enabled) {
    const value = enabled ? 'contacts' : 'off';
    if (category === 'messages')
        reactionsMessages.value = value;
    else
        reactionsStories.value = value;
    saveReactionsSettings();
}
function setReactionSource(category, event) {
    const value = event.currentTarget.value;
    if (category === 'messages')
        reactionsMessages.value = value;
    else
        reactionsStories.value = value;
    saveReactionsSettings();
}
function loadReactionsSettings() {
    return __awaiter(this, void 0, void 0, function* () {
        const settingsValue = yield notificationsManager.getReactionsNotifySettings();
        if (!lifecycle.disposed)
            syncReactions(settingsValue);
    });
}
function loadContactSetting() {
    return __awaiter(this, void 0, void 0, function* () {
        const enabled = yield notificationsManager.getContactSignUpNotification();
        if (lifecycle.disposed)
            return;
        contactJoined.value = enabled;
        initialContactJoined.value = enabled;
        contactLoaded.value = true;
    });
}
function saveContactSetting() {
    if (contactLoaded.value && contactJoined.value !== initialContactJoined.value) {
        void notificationsManager.setContactSignUpNotification(!contactJoined.value);
    }
}
subscribeToRootScopeEvent('notify_settings', (update) => {
    const inputKey = convertKeyToInputKey(update.peer._);
    if (!isNotificationInputKey(inputKey))
        return;
    notifySettings.value = Object.assign(Object.assign({}, notifySettings.value), { [inputKey]: update.notify_settings });
    void syncNotifyDraft(inputKey, update.notify_settings);
    if (inputKey === 'inputNotifyUsers')
        syncStoriesDraft(update.notify_settings);
}, lifecycle);
void Promise.all([
    ...NOTIFICATION_INPUT_KEYS.map((inputKey) => loadNotifySettings(inputKey)),
    loadReactionsSettings(),
    loadContactSetting()
]);
onBeforeUnmount(() => {
    NOTIFICATION_INPUT_KEYS.forEach((inputKey) => {
        void saveNotifySettings(inputKey);
    });
    saveContactSetting();
    props.tab.setConfirmationGuard();
    lifecycle.dispose();
});</script>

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

  template(v-for="section in NOTIFICATION_SECTIONS" :key="section.inputKey")
    .sidebar-left-section-container(:data-testid="'notifications-' + section.inputKey")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t(section.name) }}
            label.row.no-subtitle.row-clickable.hover-effect
              .row-title-row.row-row
                .row-title {{ t(section.typeText) }}
                .row-title.row-title-right
                  label.checkbox-field.checkbox-field-toggle
                    input.checkbox-field-input(type="checkbox" :data-testid="'notifications-' + section.inputKey + '-enabled'" :checked="notifyDrafts[section.inputKey].enabled" :aria-label="t(section.typeText)" @change="setNotifyDraft(section.inputKey, 'enabled', getChecked($event))")
                    .checkbox-toggle
                      .checkbox-toggle-circle
            label.row.no-subtitle.row-clickable.hover-effect
              .row-title-row.row-row
                .row-title {{ t('MessagePreview') }}
                .row-title.row-title-right
                  label.checkbox-field.checkbox-field-toggle
                    input.checkbox-field-input(type="checkbox" :data-testid="'notifications-' + section.inputKey + '-preview'" :checked="notifyDrafts[section.inputKey].showPreviews" :aria-label="t('MessagePreview')" @change="setNotifyDraft(section.inputKey, 'showPreviews', getChecked($event))")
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
                select.notifications-reactions-from(data-testid="notifications-reactions-messages-from" :value="reactionsMessages" :aria-label="t('ReactionsNotifyFrom')" @change="setReactionSource('messages', $event)")
                  option(value="contacts") {{ t('ReactionsNotifyContacts') }}
                  option(value="all") {{ t('ReactionsNotifyEveryone') }}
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
                select.notifications-reactions-from(data-testid="notifications-reactions-stories-from" :value="reactionsStories" :aria-label="t('ReactionsNotifyFrom')" @change="setReactionSource('stories', $event)")
                  option(value="contacts") {{ t('ReactionsNotifyContacts') }}
                  option(value="all") {{ t('ReactionsNotifyEveryone') }}
          label.row.no-subtitle.row-clickable.hover-effect(v-if="reactionsMessages !== 'off' || reactionsStories !== 'off'")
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
              .row-title {{ t('ContactJoined') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="notifications-contact-joined" :checked="contactJoined" :aria-label="t('ContactJoined')" @change="contactJoined = getChecked($event)")
                  .checkbox-toggle
                    .checkbox-toggle-circle
</template>
