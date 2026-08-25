<script setup>var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var _a;
import {computed, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter, subscribeToRootScopeEvent} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import {AgeVerificationPopup} from '@components/popups/ageVerification';
import {clearSensitiveSpoilers} from '@components/wrappers/mediaSpoiler';
import {toastNew} from '@components/toast';
import {wrapEmailPattern} from '@components/popups/emailSetup';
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
    premium: {type: Boolean, required: false},
    eventSource: {type: Object, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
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
    void import('@components/popups/passkey').then(({default: showPasskeyPopup}) => {
        showPasskeyPopup((passkey) => {
            passkeysController.update(passkey);
            navigationController.openPasskeys(passkeysController);
        });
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
        void AgeVerificationPopup.create().then((verified) => __awaiter(this, void 0, void 0, function* () {
            if(!verified)
                return;
            yield controller.setSensitiveEnabled(true);
            clearSensitiveSpoilers();
        }));
        return;
    }
    void controller.setSensitiveEnabled(enabled).catch(() => {
        toastNew({langPackKey: 'Error.AnError'});
        input.checked = !enabled;
    });
}
function clearPayments() {
    return __awaiter(this, void 0, void 0, function* () {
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
            const {default: confirmationPopup} = yield import('@components/confirmationPopup');
            yield confirmationPopup(options);
        }
        catch(_a) {
            return;
        }
        const [info, payment] = options.checkboxes.map((checkbox) => checkbox.checkboxField.checked);
        isClearing.value = true;
        try {
            yield props.managers.appPaymentsManager.clearSavedInfo(info, payment);
            if(info || payment) {
                toastNew({
                    langPackKey: info && payment ? 'PrivacyPaymentsPaymentShippingCleared' : (info ? 'PrivacyPaymentsShippingInfoCleared' : 'PrivacyPaymentsPaymentInfoCleared')
                });
            }
        }
        finally {
            isClearing.value = false;
        }
    });
}
function deleteDrafts() {
    return __awaiter(this, void 0, void 0, function* () {
        const [{default: PopupElement}, {default: PopupPeer}] = yield Promise.all([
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
    });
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
          .sidebar-left-h2.sidebar-left-section-name {{ t('SessionsInfo') }}

          label.row.row-with-icon.row-clickable.hover-effect(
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
              .row-subtitle {{ snapshot.loaded ? t(snapshot.blockedCount ? 'PrivacySettingsController.UserCount' : 'BlockedEmpty', snapshot.blockedCount ? [snapshot.blockedCount] : [0]) : t('Loading') }}

          label.row.row-with-icon.row-clickable.hover-effect(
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
              .row-subtitle {{ t('Privacy.Websites', [snapshot.webAuthorizations.length]) }}

          label.row.row-with-icon.row-clickable.hover-effect(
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
              .row-subtitle(ref="autoDeleteHost") {{ autoDeleteText() }}

          label.row.row-with-icon.row-clickable.hover-effect(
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
              .row-subtitle {{ snapshot.loaded ? t(snapshot.passcodeEnabled ? 'PrivacyAndSecurity.Item.On' : 'PrivacyAndSecurity.Item.Off') : t('Loading') }}

          label.row.row-with-icon.row-clickable.hover-effect(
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
              .row-subtitle {{ snapshot.passwordState ? t(snapshot.passwordState.pFlags.has_password ? 'PrivacyAndSecurity.Item.On' : 'PrivacyAndSecurity.Item.Off') : t('Loading') }}

          label.row.row-with-icon.row-clickable.hover-effect(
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
              .row-subtitle(ref="loginEmailHost")

          label.row.row-with-icon.row-clickable.hover-effect(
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
              .row-subtitle {{ passkeysSnapshot.loaded ? t('Passkeys', [passkeysSnapshot.passkeys.length]) : t('Loading') }}
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('ClearOtherSessionsHelp') }}

  .sidebar-left-section-container(data-testid="privacy-navigation-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content.privacy-navigation-container
          .sidebar-left-h2.sidebar-left-section-name {{ t('PrivacyTitle') }}
          template(v-for="row in privacyRows" :key="row.key")
            label.row.row-with-icon.row-clickable.hover-effect(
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
                .row-subtitle {{ privacyText(row.key) }}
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
</template>
