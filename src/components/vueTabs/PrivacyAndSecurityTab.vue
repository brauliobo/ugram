<script setup vapor>var _a;
import {computed, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, subscribeToRootScopeEvent} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import {toastNew} from '@components/toast';
import {SETTINGS_INIT} from '@config/state';
import {createShadowHideRule, exportShadowHideRules, importShadowHideRules} from '@/ugram/features/shadowHide';
import {wrapEmailPattern} from '@components/vueTabs/emailPattern';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import {findExistingOrCreateCustomOption} from '@components/sidebarLeft/tabs/autoDeleteMessages/options';
import convertKeyToInputKey from '@helpers/string/convertKeyToInputKey';
import rootScope from '@lib/rootScope';
import {createPrivacyAndSecurityController, getPrivacyRowText, isPremiumFeaturesHidden, PRIVACY_AND_SECURITY_ROWS} from '@components/vueTabs/privacyAndSecurityModel';
import {createPasskeysController} from '@components/vueTabs/passkeysController';
import {createPrivacyAndSecurityNavigationController} from '@components/vueTabs/privacyAndSecurityNavigation';
import usePasskeys from '@/vue/composables/usePasskeys';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    managers: {type: Object, required: true},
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
const isPremium = ref((_a = props.premium) !== null && _a !== void 0 ? _a : rootScope.getPremium());
const controller = createPrivacyAndSecurityController({
    payload: props.payload,
    managers: props.managers,
    premium: isPremium.value
});
const passkeysController = createPasskeysController({
    accountManager: props.managers.appAccountManager,
    getMaxPasskeys: () => Promise.resolve(props.payload.appConfig).then((config) => config.passkeys_account_passkeys_max || 0)
});
const {snapshot: passkeysSnapshot} = usePasskeys(passkeysController, {dispose: true});
const navigationController = createPrivacyAndSecurityNavigationController({
    navigation: props.navigation,
    passwordManager: props.managers.passwordManager,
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
    const appConfig = snapshot.value.appConfig;
    if(!appConfig)
        return [];
    const hidden = isPremiumFeaturesHidden(appConfig, isPremium.value);
    return PRIVACY_AND_SECURITY_ROWS.filter((row) => !row.premiumOnly || !hidden);
});
const passkeysVisible = computed(() => {
    const appConfig = snapshot.value.appConfig;
    return !!passkeysSnapshot.value.passkeys.length || !!(appConfig === null || appConfig === void 0 ? void 0 : appConfig.settings_display_passkeys) && IS_WEB_AUTHN_SUPPORTED;
});
const ugram = computed(() => settings.value?.ugram || SETTINGS_INIT.ugram);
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
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'ugram-shadow-hide.json';
    anchor.click();
    URL.revokeObjectURL(url);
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
        inputPrivacyKeyPhoneNumber: 'phone-number',
        inputPrivacyKeyStatusTimestamp: 'last-seen',
        inputPrivacyKeyProfilePhoto: 'profile-photo',
        inputPrivacyKeyAbout: 'about',
        inputPrivacyKeyPhoneCall: 'calls',
        inputPrivacyKeyForwards: 'forward-messages',
        inputPrivacyKeyChatInvite: 'add-to-groups',
        inputPrivacyKeyVoiceMessages: 'voice-messages',
        new_noncontact_peers_require_premium: 'messages',
        inputPrivacyKeyBirthday: 'birthday',
        inputPrivacyKeyStarGiftsAutoSave: 'gifts',
        inputPrivacyKeySavedMusic: 'saved-music'
    };
    return ids[key] || key;
}
function privacyTabId(row) {
    const ids = {
        inputPrivacyKeyPhoneNumber: 'phoneNumber',
        inputPrivacyKeyStatusTimestamp: 'lastSeen',
        inputPrivacyKeyProfilePhoto: 'profilePhoto',
        inputPrivacyKeyAbout: 'about',
        inputPrivacyKeyPhoneCall: 'calls',
        inputPrivacyKeyForwards: 'forwardMessages',
        inputPrivacyKeyChatInvite: 'addToGroups',
        inputPrivacyKeyVoiceMessages: 'voices',
        new_noncontact_peers_require_premium: 'messages',
        inputPrivacyKeyBirthday: 'birthday',
        inputPrivacyKeyStarGiftsAutoSave: 'gifts',
        inputPrivacyKeySavedMusic: 'savedMusic'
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
function openLoginEmail() {
    var _a;
    const pattern = (_a = snapshot.value.passwordState) === null || _a === void 0 ? void 0 : _a.login_email_pattern;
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
        await props.managers.appPaymentsManager.clearSavedInfo(info, payment);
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
                    void props.managers.appDraftsManager.clearAllDrafts().finally(() => {
                        isDeleting.value = false;
                    });
                }
            }],
        titleLangKey: 'AreYouSureClearDraftsTitle',
        descriptionLangKey: 'AreYouSureClearDrafts'
    });
    popup.show();
}
watch(() => { var _a; return (_a = snapshot.value.passwordState) === null || _a === void 0 ? void 0 : _a.login_email_pattern; }, () => {
    var _a;
    if(!loginEmailHost.value)
        return;
    const pattern = (_a = snapshot.value.passwordState) === null || _a === void 0 ? void 0 : _a.login_email_pattern;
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
    subscribeToRootScopeEvent('premium_toggle', (value) => {
        isPremium.value = value;
        controller.setPremium(value);
    }, lifecycle, props.eventSource);
    subscribeToRootScopeEvent('peer_block', () => {
        void controller.refreshBlocked();
    }, lifecycle, props.eventSource);
    subscribeToRootScopeEvent('privacy_update', (update) => {
        const key = convertKeyToInputKey(update.key._);
        void controller.refreshPrivacyRow(key);
    }, lifecycle, props.eventSource);
    subscribeToRootScopeEvent('settings_updated', ({key, value}) => {
        if(key === 'settings.passcode.enabled')
            controller.setPasscodeEnabled(!!value);
    }, lifecycle, props.eventSource);
    void controller.load();
    void passkeysController.load();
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
  .sidebar-left-section-container(data-testid="privacy-sessions-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            data-testid="privacy-row-blocked-users"
            :class="{'is-disabled': !snapshot.loaded}"
            :aria-disabled="!snapshot.loaded"
            :tabindex="snapshot.loaded ? 0 : -1"
            role="button"
            @click="snapshot.loaded && navigationController.openBlockedUsers(snapshot.blockedPeerIds)"
            @keydown.enter="snapshot.loaded && navigationController.openBlockedUsers(snapshot.blockedPeerIds)"
            @keydown.space.prevent="snapshot.loaded && navigationController.openBlockedUsers(snapshot.blockedPeerIds)"
          )
            span.row-icon.tgico.tgico-deleteuser {{ getIconContent('deleteuser') }}
            .row-title-row.row-row
              .row-title {{ t('BlockedUsers') }}
              .row-title.row-title-right.row-title-right-secondary {{ snapshot.loaded ? t(snapshot.blockedCount ? 'PrivacySettingsController.UserCount' : 'BlockedEmpty', snapshot.blockedCount ? [snapshot.blockedCount] : [0]) : t('Loading') }}

          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            v-if="snapshot.webAuthorizations.length"
            data-testid="privacy-row-web-sessions"
            role="button"
            tabindex="0"
            @click="openWebSessions"
            @keydown.enter="openWebSessions"
            @keydown.space.prevent="openWebSessions"
          )
            span.row-icon.tgico.tgico-mention {{ getIconContent('mention') }}
            .row-title-row.row-row
              .row-title {{ t('OtherWebSessions') }}
              .row-title.row-title-right.row-title-right-secondary {{ t('Privacy.Websites', [snapshot.webAuthorizations.length]) }}

          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            data-testid="privacy-row-auto-delete"
            :class="{'is-disabled': snapshot.autoDeletePeriod === undefined}"
            :aria-disabled="snapshot.autoDeletePeriod === undefined"
            :tabindex="snapshot.autoDeletePeriod === undefined ? -1 : 0"
            role="button"
            @click="openAutoDelete"
            @keydown.enter="openAutoDelete"
            @keydown.space.prevent="openAutoDelete"
          )
            span.row-icon.tgico.tgico-auto_delete_circle_clock {{ getIconContent('auto_delete_circle_clock') }}
            .row-title-row.row-row
              .row-title {{ t('AutoDeleteMessages') }}
              .row-title.row-title-right.row-title-right-secondary(ref="autoDeleteHost") {{ autoDeleteText() }}

          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            data-testid="privacy-row-passcode"
            :class="{'is-disabled': !snapshot.loaded}"
            :aria-disabled="!snapshot.loaded"
            :tabindex="snapshot.loaded ? 0 : -1"
            role="button"
            @click="snapshot.loaded && openPasscode()"
            @keydown.enter="snapshot.loaded && openPasscode()"
            @keydown.space.prevent="snapshot.loaded && openPasscode()"
          )
            span.row-icon.tgico.tgico-key {{ getIconContent('key') }}
            .row-title-row.row-row
              .row-title {{ t('PasscodeLock.Item.Title') }}
              .row-title.row-title-right.row-title-right-secondary {{ snapshot.loaded ? t(snapshot.passcodeEnabled ? 'PrivacyAndSecurity.Item.On' : 'PrivacyAndSecurity.Item.Off') : t('Loading') }}

          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            data-testid="privacy-row-two-factor"
            :class="{'is-disabled': !snapshot.passwordState}"
            :aria-disabled="!snapshot.passwordState"
            :tabindex="snapshot.passwordState ? 0 : -1"
            role="button"
            @click="openTwoFactor"
            @keydown.enter="openTwoFactor"
            @keydown.space.prevent="openTwoFactor"
          )
            span.row-icon.tgico.tgico-lock {{ getIconContent('lock') }}
            .row-title-row.row-row
              .row-title {{ t('TwoStepVerification') }}
              .row-title.row-title-right.row-title-right-secondary {{ snapshot.passwordState ? t(snapshot.passwordState.pFlags.has_password ? 'PrivacyAndSecurity.Item.On' : 'PrivacyAndSecurity.Item.Off') : t('Loading') }}

          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            v-if="snapshot.passwordState?.login_email_pattern"
            data-testid="privacy-row-login-email"
            role="button"
            tabindex="0"
            @click="openLoginEmail"
            @keydown.enter="openLoginEmail"
            @keydown.space.prevent="openLoginEmail"
          )
            span.row-icon.tgico.tgico-email {{ getIconContent('email') }}
            .row-title-row.row-row
              .row-title {{ t('LoginEmail') }}
              .row-title.row-title-right.row-title-right-secondary(ref="loginEmailHost")

          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            v-if="passkeysVisible"
            data-testid="privacy-row-passkeys"
            :class="{'is-disabled': !snapshot.loaded}"
            :aria-disabled="!snapshot.loaded"
            :tabindex="snapshot.loaded ? 0 : -1"
            role="button"
            @click="snapshot.loaded && openPasskeys()"
            @keydown.enter="snapshot.loaded && openPasskeys()"
            @keydown.space.prevent="snapshot.loaded && openPasskeys()"
          )
            span.row-icon.tgico.tgico-faceid {{ getIconContent('faceid') }}
            .row-title-row.row-row
              .row-title {{ t('Privacy.Passkeys') }}
              .row-title.row-title-right.row-title-right-secondary {{ passkeysSnapshot.loaded ? t('Passkeys', [passkeysSnapshot.passkeys.length]) : t('Loading') }}

  .sidebar-left-section-container(data-testid="privacy-navigation-section")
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
              span.row-icon.tgico(:class="'tgico-' + row.icon") {{ getIconContent(row.icon) }}
              .row-title-row.row-row
                .row-title
                  | {{ t(row.title) }}
                  span.privacy-premium-icon.tgico.tgico-star(:class="{hide: !isPremium}" v-if="row.premiumOnly") {{ getIconContent('star') }}
                .row-title.row-title-right.row-title-right-secondary {{ privacyText(row.key) }}
    .sidebar-left-section-caption.sidebar-left-section-content {{ t(snapshot.privacyCaption || 'Loading') }}

  .sidebar-left-section-container(
    v-if="snapshot.newChatsVisible"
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

  .sidebar-left-section-container(data-testid="privacy-payments-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('PrivacyPayments') }}
          button.btn-primary.btn-transparent(
            ref="clearButton"
            type="button"
            data-testid="privacy-clear-payments"
            :disabled="isClearing"
            @click="clearPayments"
          )
            span.tgico.button-icon {{ getIconContent('delete') }}
            | {{ t('PrivacyPaymentsClear') }}
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('PrivacyPaymentsClearInfo') }}

  .sidebar-left-section-container(data-testid="privacy-drafts-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('FilterChats') }}
          button.btn-primary.btn-transparent(
            ref="deleteButton"
            type="button"
            data-testid="privacy-delete-drafts"
            :disabled="isDeleting"
            @click="deleteDrafts"
          )
            span.tgico.button-icon {{ getIconContent('delete') }}
            | {{ t('PrivacyDeleteCloudDrafts') }}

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
                button.btn-icon.privacy-filter-delete(
                  type="button"
                  :data-testid="'ugram-filter-rule-delete-' + rule.id"
                  :aria-label="t('Delete')"
                  @click.stop="deleteShadowHideRule(rule)"
                )
                  span.tgico {{ getIconContent('delete') }}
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
