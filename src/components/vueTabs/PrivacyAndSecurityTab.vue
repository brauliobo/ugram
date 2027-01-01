<script setup>
import ContactPrivacy from '@components/vueTabs/ContactPrivacy.vue';
import {computed, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, subscribeToRootScopeEvent} from '@/vue/adapters';
import AccountInactivity from '@components/vueTabs/AccountInactivity.vue';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import {toastNew} from '@components/toast';
import {createShadowHideRule, exportShadowHideRules, importShadowHideRules} from '@/ugram/features/shadowHide';
import {getPlatformShell} from '@/ugram/platform';
import {wrapEmailPattern} from '@components/vueTabs/emailPattern';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import {findExistingOrCreateCustomOption} from '@components/sidebarLeft/tabs/autoDeleteMessages/options';
import {joinDeepPath} from '@helpers/object/setDeepProperty';
import {createPrivacyAndSecurityController, getPrivacyRowText, isPremiumFeaturesHidden, PRIVACY_AND_SECURITY_ROWS} from '@components/vueTabs/privacyAndSecurityModel';
import {createPasskeysController} from '@components/vueTabs/passkeysController';
import {createPrivacyAndSecurityNavigationController} from '@components/vueTabs/privacyAndSecurityNavigation';
import usePasskeys from '@/vue/composables/usePasskeys';
import backend, {BACKEND_EVENTS} from '@backend';
import {PrivacyKeyKind} from '@backend/model';
const props = defineProps({
    tab: {type: Object, required: true},
    navigation: {type: Object, required: true},
    actions: {type: Object, required: true},
    premium: {type: Boolean, required: false},
    eventSource: {type: Object, required: false},
    settingsAdapter: {type: Object, default: undefined},
    i18nAdapter: {type: Object, default: undefined}
});
const lifecycle = createAdapterLifecycle();
const settingsAdapter = props.settingsAdapter || createAppSettingsAdapter();
const i18nAdapter = props.i18nAdapter || createI18nAdapter();
const settings = shallowRef(settingsAdapter.getSnapshot());
const draftRule = ref('');
const languageVersion = ref(0);
function reportError(error) {
    console.error(error);
    toastNew({langPackKey: 'Error.AnError'});
}
const isPremium = ref(props.premium ?? (backend.supports('session.premium') && backend.session.peekPremium()));
const controller = createPrivacyAndSecurityController({
    onError: reportError,
    premium: isPremium.value
});
const passkeysController = createPasskeysController({
    getMaxPasskeys: async() => (await backend.session.getLimits()).passkeys
});
const {snapshot: passkeysSnapshot} = usePasskeys(passkeysController, {dispose: true});
const navigationController = createPrivacyAndSecurityNavigationController({
    navigation: props.navigation,
    formatEmailPattern: wrapEmailPattern
});
const snapshot = shallowRef(controller.getSnapshot());
const clearButton = ref();
const deleteButton = ref();
const loginEmailHost = ref();
const autoDeleteHost = ref();
const isClearing = ref(false);
const isDeleting = ref(false);
const privacyRows = computed(() => {
    const availability = snapshot.value.availability;
    if(!backend.supports('privacy.rules')) return [];
    const hidden = !availability || isPremiumFeaturesHidden(availability, isPremium.value);
    return PRIVACY_AND_SECURITY_ROWS.filter((row) => (!row.premiumOnly || !hidden) && (!row.global || snapshot.value.globalPrivacy));
});
const passkeysVisible = computed(() => {
    const availability = snapshot.value.availability;
    return !!passkeysSnapshot.value.passkeys.length || Boolean(availability && availability.passkeys && IS_WEB_AUTHN_SUPPORTED);
});
const ugram = computed(() => settings.value?.ugram || backend.model.localSettings.defaults().ugram);
function setUgramSetting(path, value) {
    void settingsAdapter.setPath(['ugram', ...path], value);
    settings.value = settingsAdapter.getSnapshot();
}
function setGhostMode(key, value) {
    setUgramSetting(['ghostMode', key], value);
}
function setAppearance(key, value) {
    setUgramSetting(['appearance', key], value);
}
function setFiltersEnabled(value) {
    setUgramSetting(['filters', 'enabled'], value);
}
function setFilterRules(rules) {
    setUgramSetting(['filters', 'rules'], rules.map((rule) => Object.assign({}, rule)));
}
function addShadowHideRule() {
    const rule = createShadowHideRule(draftRule.value.trim());
    if(!rule) {
        toastNew({langPackKey: 'Ugram.Filters.InvalidRule'});
        return;
    }
    setFilterRules([...ugram.value.filters.rules, rule]);
    draftRule.value = '';
}
function setRuleEnabled(rule, enabled) {
    setFilterRules(ugram.value.filters.rules.map((item) => item.id === rule.id ? Object.assign({}, item, {enabled}) : item));
}
function deleteShadowHideRule(rule) {
    setFilterRules(ugram.value.filters.rules.filter((item) => item.id !== rule.id));
}
function exportRules() {
    const rules = ugram.value.filters.rules.map((rule) => Object.assign({}, rule));
    const blob = new Blob([exportShadowHideRules(rules)], {type: 'application/json'});
    void getPlatformShell().saveFile?.({
        blob,
        fileName: 'ugram-shadow-hide.json',
        mimeType: 'application/json'
    });
}
function importRules() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json';
    input.onchange = async() => {
        const text = await input.files?.[0]?.text();
        if(!text) {
            return;
        }
        setFilterRules(importShadowHideRules(text));
    };
    input.click();
}
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function getChecked(event) {
    return event.currentTarget.checked;
}
function privacyRowTestId(key) {
    const ids = {
        [PrivacyKeyKind.PHONE_NUMBER]: 'phone-number',
        [PrivacyKeyKind.STATUS_TIMESTAMP]: 'last-seen',
        [PrivacyKeyKind.PROFILE_PHOTO]: 'profile-photo',
        [PrivacyKeyKind.ABOUT]: 'about',
        [PrivacyKeyKind.PHONE_CALL]: 'calls',
        [PrivacyKeyKind.FORWARDS]: 'forward-messages',
        [PrivacyKeyKind.CHAT_INVITE]: 'add-to-groups',
        [PrivacyKeyKind.VOICE_MESSAGES]: 'voice-messages',
        new_noncontact_peers_require_premium: 'messages',
        [PrivacyKeyKind.BIRTHDAY]: 'birthday',
        [PrivacyKeyKind.STAR_GIFTS_AUTO_SAVE]: 'gifts',
        [PrivacyKeyKind.SAVED_MUSIC]: 'saved-music'
    };
    return ids[key] || key;
}
function privacyTabId(row) {
    const ids = {
        [PrivacyKeyKind.PHONE_NUMBER]: 'phoneNumber',
        [PrivacyKeyKind.STATUS_TIMESTAMP]: 'lastSeen',
        [PrivacyKeyKind.PROFILE_PHOTO]: 'profilePhoto',
        [PrivacyKeyKind.ABOUT]: 'about',
        [PrivacyKeyKind.PHONE_CALL]: 'calls',
        [PrivacyKeyKind.FORWARDS]: 'forwardMessages',
        [PrivacyKeyKind.CHAT_INVITE]: 'addToGroups',
        [PrivacyKeyKind.VOICE_MESSAGES]: 'voices',
        new_noncontact_peers_require_premium: 'messages',
        [PrivacyKeyKind.BIRTHDAY]: 'birthday',
        [PrivacyKeyKind.STAR_GIFTS_AUTO_SAVE]: 'gifts',
        [PrivacyKeyKind.SAVED_MUSIC]: 'savedMusic'
    };
    return ids[row.key];
}
function openPrivacy(row) {
    const globalPrivacy = row.global ? snapshot.value.globalPrivacy : undefined;
    navigationController.openPrivacy(privacyTabId(row), globalPrivacy, (settings) => {
        controller.setGlobalPrivacy(settings);
    });
}
function privacyText(key) {
    const row = snapshot.value.privacyRows[key];
    return row ? getPrivacyRowText(row, t) : t('Loading');
}
function autoDeleteText() {
    const period = snapshot.value.autoDeletePeriod;
    if(!period)
        return t('Off');
    return findExistingOrCreateCustomOption(period).label().textContent || t('Loading');
}
async function openPassport() {
    const {showPassport} = await import('@components/popups/passport');
    showPassport(undefined, controller.refreshPassword);
}
function openTwoFactor() {
    const passwordState = snapshot.value.passwordState;
    if(passwordState)
        navigationController.openTwoFactor(passwordState);
}
function openPasskeys() {
    if(passkeysSnapshot.value.passkeys.length) {
        navigationController.openPasskeys(passkeysController);
        return;
    }
    props.actions.openPasskeyDetails({
        controller: passkeysController,
        onCreation: () => navigationController.openPasskeys(passkeysController)
    });
}
function openPasscode() {
    navigationController.openPasscode(snapshot.value.passcodeEnabled);
}
function openWebSessions() {
    navigationController.openActiveWebSessions(snapshot.value.webAuthorizations, () => {
        void controller.refreshWebAuthorizations();
    });
}
function openAutoDelete() {
    const period = snapshot.value.autoDeletePeriod;
    if(period === undefined)
        return;
    navigationController.openAutoDelete(period, (nextPeriod) => {
        controller.setAutoDeletePeriod(nextPeriod);
    });
}
const loginEmailPattern = computed(() => backend.supports('account.loginEmail') ?
    backend.model.auth.passwordDetails(snapshot.value.passwordState)?.loginEmailPattern :
    undefined);
function openLoginEmail() {
    const pattern = loginEmailPattern.value;
    if(pattern)
        navigationController.openChangeLoginEmail(pattern.includes(' '));
}
function setSensitive(event) {
    const enabled = getChecked(event);
    const input = event.currentTarget;
    if(enabled && snapshot.value.needAgeVerification && !snapshot.value.ageVerified) {
        input.checked = false;
        void props.actions.openAgeVerification().then(async(verified) => {
            if(!verified)
                return;
            await controller.setSensitiveEnabled(true);
            props.actions.clearSensitiveSpoilers();
        });
        return;
    }
    void controller.setSensitiveEnabled(enabled).catch(() => {
        toastNew({langPackKey: 'Error.AnError'});
        input.checked = !enabled;
    });
}
async function clearPayments() {
    const options = {
        titleLangKey: 'PrivacyPaymentsClearAlertTitle',
        descriptionLangKey: 'PrivacyPaymentsClearAlertText',
        button: {langKey: 'Clear'},
        checkboxes: [{
                text: 'PrivacyClearShipping',
                checked: true
            }, {
                text: 'PrivacyClearPayment',
                checked: true
            }]
    };
    try {
        const {default: confirmationPopup} = await import('@components/confirmationPopup');
        await confirmationPopup(options);
    }
    catch(_a) {
        return;
    }
    const [info, payment] = options.checkboxes.map((checkbox) => checkbox.checkboxField.checked);
    isClearing.value = true;
    try {
        await backend.payments.clearSavedInfo(info, payment);
        if(info || payment) {
            toastNew({
                langPackKey: info && payment ? 'PrivacyPaymentsPaymentShippingCleared' : (info ? 'PrivacyPaymentsShippingInfoCleared' : 'PrivacyPaymentsPaymentInfoCleared')
            });
        }
    }
    finally {
        isClearing.value = false;
    }
}
async function deleteDrafts() {
    const [{default: PopupElement}, {default: PopupPeer}] = await Promise.all([
        import('@components/popups'),
        import('@components/popups/peer')
    ]);
    if(lifecycle.disposed)
        return;
    const popup = PopupElement.createPopup(PopupPeer, 'popup-delete-drafts', {
        buttons: [{
                langKey: 'Delete',
                isDanger: true,
                callback: () => {
                    isDeleting.value = true;
                    void backend.drafts.clearAll().finally(() => {
                        isDeleting.value = false;
                    });
                }
            }],
        titleLangKey: 'AreYouSureClearDraftsTitle',
        descriptionLangKey: 'AreYouSureClearDrafts'
    });
    popup.show();
}
watch(loginEmailPattern, (pattern) => {
    if(!loginEmailHost.value)
        return;
    loginEmailHost.value.replaceChildren(pattern ? wrapEmailPattern(pattern) : '');
});
watch(() => snapshot.value.autoDeletePeriod, () => {
    var _a;
    (_a = autoDeleteHost.value) === null || _a === void 0 ? void 0 : _a.replaceChildren(autoDeleteText());
});
onMounted(() => {
    props.tab.container.classList.add('dont-u-dare-block-me', 'privacy-and-security-container');
    settingsAdapter.subscribe(({settings: nextSettings}) => {
        settings.value = nextSettings;
    }, lifecycle);
    i18nAdapter.subscribe(() => {
        languageVersion.value++;
    }, lifecycle);
    controller.subscribe((nextSnapshot) => {
        snapshot.value = nextSnapshot;
    });
    subscribeToRootScopeEvent(BACKEND_EVENTS.PREMIUM_TOGGLE, (value) => {
        isPremium.value = value;
        controller.setPremium(value);
    }, lifecycle, props.eventSource);
    subscribeToRootScopeEvent(BACKEND_EVENTS.PEER_BLOCK, () => {
        void controller.refreshBlocked();
    }, lifecycle, props.eventSource);
    if(backend.supports('privacy.rules')) subscribeToRootScopeEvent(BACKEND_EVENTS.PRIVACY_UPDATE, (update) => {
        const key = backend.model.privacy.privacyKeyKind(update.key);
        if(key) {
            void controller.refreshPrivacyRow(key);
        }
    }, lifecycle, props.eventSource);
    subscribeToRootScopeEvent(BACKEND_EVENTS.SETTINGS_UPDATED, ({key, value}) => {
        if(key === joinDeepPath('settings', 'passcode', 'enabled'))
            controller.setPasscodeEnabled(!!value);
    }, lifecycle, props.eventSource);
    void controller.load();
    if(backend.supports('account.passkeys')) void passkeysController.load().catch(reportError);
});
onBeforeUnmount(() => {
    void controller.saveNewChats();
    controller.dispose();
    navigationController.dispose();
    props.tab.container.classList.remove('dont-u-dare-block-me', 'privacy-and-security-container');
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.privacy-and-security-settings(data-testid="privacy-and-security-settings" :aria-busy="snapshot.loading")
  ContactPrivacy(:t="t" @blocked="controller.refreshBlocked" @error="reportError")
  .sidebar-left-section-container(data-testid="privacy-sessions-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            v-if="snapshot.blocked"
            data-testid="privacy-row-blocked-users"
            tabindex="0"
            role="button"
            @click="navigationController.openBlockedUsers(snapshot.blocked)"
            @keydown.enter="navigationController.openBlockedUsers(snapshot.blocked)"
            @keydown.space.prevent="navigationController.openBlockedUsers(snapshot.blocked)"
          )
            Icon.row-icon.tgico-deleteuser(name="deleteuser")
            .row-title-row.row-row
              .row-title {{ t('BlockedUsers') }}
              .row-title.row-title-right.row-title-right-secondary {{ t(snapshot.blocked.total ? 'PrivacySettingsController.UserCount' : 'BlockedEmpty', snapshot.blocked.total ? [snapshot.blocked.total] : [0]) }}

          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            v-if="snapshot.webAuthorizations.length"
            data-testid="privacy-row-web-sessions"
            role="button"
            tabindex="0"
            @click="openWebSessions"
            @keydown.enter="openWebSessions"
            @keydown.space.prevent="openWebSessions"
          )
            Icon.row-icon.tgico-mention(name="mention")
            .row-title-row.row-row
              .row-title {{ t('OtherWebSessions') }}
              .row-title.row-title-right.row-title-right-secondary {{ t('Privacy.Websites', [snapshot.webAuthorizations.length]) }}

          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            v-if="snapshot.autoDeletePeriod !== undefined"
            data-testid="privacy-row-auto-delete"
            tabindex="0"
            role="button"
            @click="openAutoDelete"
            @keydown.enter="openAutoDelete"
            @keydown.space.prevent="openAutoDelete"
          )
            Icon.row-icon.tgico-auto_delete_circle_clock(name="auto_delete_circle_clock")
            .row-title-row.row-row
              .row-title {{ t('AutoDeleteMessages') }}
              .row-title.row-title-right.row-title-right-secondary(ref="autoDeleteHost") {{ autoDeleteText() }}

          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            v-if="snapshot.passcodeEnabled !== undefined"
            data-testid="privacy-row-passcode"
            tabindex="0"
            role="button"
            @click="openPasscode()"
            @keydown.enter="openPasscode()"
            @keydown.space.prevent="openPasscode()"
          )
            Icon.row-icon.tgico-key(name="key")
            .row-title-row.row-row
              .row-title {{ t('PasscodeLock.Item.Title') }}
              .row-title.row-title-right.row-title-right-secondary {{ t(snapshot.passcodeEnabled ? 'PrivacyAndSecurity.Item.On' : 'PrivacyAndSecurity.Item.Off') }}

          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            v-if="snapshot.passwordState"
            data-testid="privacy-row-two-factor"
            tabindex="0"
            role="button"
            @click="openTwoFactor"
            @keydown.enter="openTwoFactor"
            @keydown.space.prevent="openTwoFactor"
          )
            Icon.row-icon.tgico-lock(name="lock")
            .row-title-row.row-row
              .row-title {{ t('TwoStepVerification') }}
              .row-title.row-title-right.row-title-right-secondary {{ t(backend.model.auth.hasPassword(snapshot.passwordState) ? 'PrivacyAndSecurity.Item.On' : 'PrivacyAndSecurity.Item.Off') }}

          button.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            v-if="backend.supports('passport') && backend.model.auth.passwordDetails(snapshot.passwordState)?.hasPassport"
            type="button"
            data-testid="privacy-row-passport"
            @click="openPassport"
          )
            Icon.row-icon.tgico-document(name="document")
            .row-title-row.row-row
              .row-title {{ t('TelegramPassport') }}

          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            v-if="loginEmailPattern"
            data-testid="privacy-row-login-email"
            role="button"
            tabindex="0"
            @click="openLoginEmail"
            @keydown.enter="openLoginEmail"
            @keydown.space.prevent="openLoginEmail"
          )
            Icon.row-icon.tgico-email(name="email")
            .row-title-row.row-row
              .row-title {{ t('LoginEmail') }}
              .row-title.row-title-right.row-title-right-secondary(ref="loginEmailHost")

          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            v-if="passkeysVisible && passkeysSnapshot.loaded"
            data-testid="privacy-row-passkeys"
            tabindex="0"
            role="button"
            @click="openPasskeys()"
            @keydown.enter="openPasskeys()"
            @keydown.space.prevent="openPasskeys()"
          )
            Icon.row-icon.tgico-faceid(name="faceid")
            .row-title-row.row-row
              .row-title {{ t('Privacy.Passkeys') }}
              .row-title.row-title-right.row-title-right-secondary {{ t('Passkeys', [passkeysSnapshot.passkeys.length]) }}

  .sidebar-left-section-container(v-if="backend.supports('privacy.rules')" data-testid="privacy-navigation-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content.privacy-navigation-container
          .sidebar-left-h2.sidebar-left-section-name {{ t('PrivacyTitle') }}
          template(v-for="row in privacyRows" :key="row.key")
            label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
              :data-testid="'privacy-row-' + privacyRowTestId(row.key)"
              role="button"
              tabindex="0"
              @click="openPrivacy(row)"
              @keydown.enter="openPrivacy(row)"
              @keydown.space.prevent="openPrivacy(row)"
            )
              Icon.row-icon(:name="row.icon" :class="'tgico-' + row.icon")
              .row-title-row.row-row
                .row-title
                  | {{ t(row.title) }}
                  Icon.privacy-premium-icon.tgico-star(:class="{hide: !isPremium}" v-if="row.premiumOnly" name="star")
                .row-title.row-title-right.row-title-right-secondary {{ privacyText(row.key) }}
    .sidebar-left-section-caption.sidebar-left-section-content {{ t(snapshot.privacyCaption || 'Loading') }}

  .sidebar-left-section-container(
    v-if="snapshot.globalPrivacy && (isPremium || snapshot.availability?.autoArchive)"
    data-testid="privacy-new-chats-section"
  )
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('NewChatsFromNonContacts') }}
          label.row.no-subtitle.row-clickable.hover-effect(data-testid="privacy-new-chats-toggle")
            .row-title-row.row-row
              .row-title {{ t('ArchiveAndMute') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    :checked="snapshot.newChatsEnabled"
                    :aria-label="t('ArchiveAndMute')"
                    @change="controller.setNewChatsEnabled(getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('ArchiveAndMuteInfo') }}

  .sidebar-left-section-container(
    v-if="snapshot.sensitiveVisible"
    data-testid="privacy-sensitive-section"
  )
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Privacy.SensitiveContent') }}
          label.row.no-subtitle.row-clickable.hover-effect(data-testid="privacy-sensitive-toggle")
            .row-title-row.row-row
              .row-title {{ t('PrivacyAndSecurity.SensitiveText') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    :checked="snapshot.sensitiveEnabled"
                    :aria-label="t('PrivacyAndSecurity.SensitiveText')"
                    @change="setSensitive"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('PrivacyAndSecurity.SensitiveDesc') }}

  .sidebar-left-section-container(v-if="backend.supports('payments.checkout')" data-testid="privacy-payments-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('PrivacyPayments') }}
          Button.btn-primary.btn-transparent(
            ref="clearButton"
            variant="ghost"
            icon="delete"
            test-id="privacy-clear-payments"
            :disabled="isClearing"
            @click="clearPayments"
          ) {{ t('PrivacyPaymentsClear') }}
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('PrivacyPaymentsClearInfo') }}

  AccountInactivity(v-if="backend.supports('account.inactivity')" :t="t" @error="reportError")

  .sidebar-left-section-container(v-if="backend.supports('messages.drafts')" data-testid="privacy-drafts-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('FilterChats') }}
          Button.btn-primary.btn-transparent(
            ref="deleteButton"
            variant="ghost"
            icon="delete"
            test-id="privacy-delete-drafts"
            :disabled="isDeleting"
            @click="deleteDrafts"
          ) {{ t('PrivacyDeleteCloudDrafts') }}

  .sidebar-left-section-container(data-testid="ugram-settings-ghost")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.Ghost.Section') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.Ghost.HideReadReceipts') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="ugram-ghost-hide-read-receipts"
                    :checked="ugram.ghostMode.hideReadReceipts"
                    :aria-label="t('Ugram.Ghost.HideReadReceipts')"
                    @change="setGhostMode('hideReadReceipts', getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.Ghost.HideTyping') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="ugram-ghost-hide-typing"
                    :checked="ugram.ghostMode.hideTyping"
                    :aria-label="t('Ugram.Ghost.HideTyping')"
                    @change="setGhostMode('hideTyping', getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.Ghost.HideOnline') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="ugram-ghost-hide-online"
                    :checked="ugram.ghostMode.hideOnline"
                    :aria-label="t('Ugram.Ghost.HideOnline')"
                    @change="setGhostMode('hideOnline', getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.Ghost.HideStories') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="ugram-ghost-hide-stories"
                    :checked="ugram.ghostMode.hideStories"
                    :aria-label="t('Ugram.Ghost.HideStories')"
                    @change="setGhostMode('hideStories', getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle

  .sidebar-left-section-container(data-testid="ugram-settings-streamer-mode")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.StreamerMode.Enabled') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="ugram-appearance-streamer-mode"
                    :checked="ugram.appearance.streamerMode"
                    :aria-label="t('Ugram.StreamerMode.Enabled')"
                    @change="setAppearance('streamerMode', getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle

  .sidebar-left-section-container(data-testid="ugram-settings-filters")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.Filters.Section') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.Filters.Enabled') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="ugram-filters-enabled"
                    :checked="ugram.filters.enabled"
                    :aria-label="t('Ugram.Filters.Enabled')"
                    @change="setFiltersEnabled(getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
          .row.no-subtitle
            .row-title-row.row-row
              .row-title {{ t('Ugram.Filters.ShadowHide') }}
          .row.no-subtitle
            input.input-field-input(
              data-testid="ugram-filter-rule-input"
              v-model="draftRule"
              :placeholder="t('Ugram.Filters.RulePlaceholder')"
              type="text"
              @keydown.enter.prevent="addShadowHideRule"
            )
          .row.no-subtitle.row-clickable.hover-effect(
            data-testid="ugram-filter-add"
            role="button"
            tabindex="0"
            @click="addShadowHideRule"
            @keydown.enter.prevent="addShadowHideRule"
            @keydown.space.prevent="addShadowHideRule"
          )
            .row-title-row.row-row
              .row-title {{ t('Ugram.Filters.AddRule') }}
          .row.no-subtitle.hover-effect(
            v-for="rule in ugram.filters.rules"
            :key="rule.id"
            :data-testid="'ugram-filter-rule-' + rule.id"
          )
            .row-title-row.row-row
              .row-title {{ rule.pattern }}
              .row-title.row-title-right.privacy-filter-rule-actions
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" :data-testid="'ugram-filter-rule-toggle-' + rule.id" :checked="rule.enabled" :aria-label="rule.pattern" @change="setRuleEnabled(rule, getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
                Button.btn-icon.privacy-filter-delete(
                  variant="danger"
                  size="sm"
                  icon="delete"
                  icon-only
                  :test-id="'ugram-filter-rule-delete-' + rule.id"
                  :aria-label="t('Delete')"
                  @click.stop="deleteShadowHideRule(rule)"
                )
          .row.no-subtitle.row-clickable.hover-effect(
            data-testid="ugram-filter-export"
            role="button"
            tabindex="0"
            @click="exportRules"
            @keydown.enter.prevent="exportRules"
            @keydown.space.prevent="exportRules"
          )
            .row-title-row.row-row
              .row-title {{ t('Ugram.Filters.Export') }}
          .row.no-subtitle.row-clickable.hover-effect(
            data-testid="ugram-filter-import"
            role="button"
            tabindex="0"
            @click="importRules"
            @keydown.enter.prevent="importRules"
            @keydown.space.prevent="importRules"
          )
            .row-title-row.row-row
              .row-title {{ t('Ugram.Filters.Import') }}
</template>

<style scoped>
.privacy-filter-rule-actions {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-2);
}

.privacy-filter-delete {
  color: var(--ds-text-secondary);
}

.privacy-filter-delete:hover {
  color: var(--ds-danger);
}
</style>
