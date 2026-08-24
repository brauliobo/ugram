<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { render } from 'solid-js/web';
import { getIconContent } from '@components/icon';
import ButtonIcon from '@components/buttonIcon';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import contextMenuController from '@helpers/contextMenuController';
import formatStarsAmount from '@appManagers/utils/payments/formatStarsAmount';
import { formatNanoton } from '@helpers/paymentsWrapCurrencyAmount';
import lottieLoader from '@lib/lottie/lottieLoader';
import apiManagerProxy from '@lib/apiManagerProxy';
import PopupElement from '@components/popups';
import PopupPremium from '@components/popups/premium';
import PopupSendGift from '@components/popups/sendGift';
import PopupStars from '@components/popups/stars';
import showLogOutPopup from '@components/popups/logOut';
import showMyQrCodePopup from '@components/popups/myQrCode';
import showPickUserPopup from '@components/popups/pickUser';
import PeerProfile from '@components/peerProfile';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import rootScope from '@lib/rootScope';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess, subscribeToRootScopeEvent } from '@/vue/adapters';
import { getActiveSessionsCount, SETTINGS_NAVIGATION_ROWS, shouldShowTonStars } from '@components/vueTabs/settingsModel';
const props = defineProps({
    tab: { type: Object, required: true }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const businessManager = managerAccess.get('appBusinessManager');
const paymentsManager = managerAccess.get('appPaymentsManager');
const languageVersion = ref(0);
const settingsSearchQuery = ref('');
const premiumBlocked = ref(false);
const premium = ref(rootScope.getPremium());
const authorizations = ref();
const connectedBot = ref();
const starsBalance = ref();
const tonBalance = ref();
const hasTonTransactions = ref(false);
const profileHost = ref();
const activeSessionsCount = computed(() => authorizations.value ? getActiveSessionsCount(authorizations.value.length, connectedBot.value) : '');
const showTonStars = computed(() => shouldShowTonStars(hasTonTransactions.value, tonBalance.value));
const filteredNavigationRows = computed(() => {
    const query = settingsSearchQuery.value.trim().toLocaleLowerCase();
    if (!query)
        return SETTINGS_NAVIGATION_ROWS;
    return SETTINGS_NAVIGATION_ROWS.filter((row) => t(row.label).toLocaleLowerCase().includes(query));
});
let profileDispose;
let getAuthorizationsPromise;
let headerActionsHost;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function handleRowKeydown(event, action) {
    if (event.key !== 'Enter' && event.key !== ' ')
        return;
    event.preventDefault();
    action();
}
function openNavigation(target) {
    props.tab.open[target]();
}
function getAuthorizations(overwrite = false) {
    if (getAuthorizationsPromise && !overwrite)
        return getAuthorizationsPromise;
    const promise = getAuthorizationsPromise = accountManager.getAuthorizations();
    void promise.finally(() => {
        if (getAuthorizationsPromise === promise)
            getAuthorizationsPromise = undefined;
    });
    return promise;
}
function updateActiveSessions() {
    return __awaiter(this, arguments, void 0, function* (overwrite = false) {
        const botPromise = businessManager.getConnectedBot(overwrite).then((bot) => {
            connectedBot.value = bot;
            return bot;
        }, () => connectedBot.value);
        const [nextAuthorizations] = yield Promise.all([
            getAuthorizations(overwrite),
            botPromise
        ]);
        if (lifecycle.disposed)
            return;
        authorizations.value = nextAuthorizations.authorizations;
    });
}
function loadStars() {
    return __awaiter(this, arguments, void 0, function* (overwrite = false) {
        var _a;
        const [starsStatus, tonStatus] = yield Promise.all([
            paymentsManager.getStarsStatus(overwrite),
            paymentsManager.getStarsStatusTon(overwrite)
        ]);
        if (lifecycle.disposed)
            return;
        starsBalance.value = Number(formatStarsAmount(starsStatus.balance));
        tonBalance.value = String(tonStatus.balance.amount);
        hasTonTransactions.value = hasTonTransactions.value || !!((_a = tonStatus.history) === null || _a === void 0 ? void 0 : _a.length);
    });
}
function onDevicesClick() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!authorizations.value)
            yield updateActiveSessions();
        try {
            connectedBot.value = yield businessManager.getConnectedBot(true);
        }
        catch (_a) {
            // Keep the latest event-backed snapshot while the sessions tab opens.
        }
        props.tab.open.activeSessions({
            authorizations: authorizations.value || [],
            connectedBot: connectedBot.value,
            onClose: () => {
                authorizations.value = undefined;
                connectedBot.value = undefined;
                void updateActiveSessions(true);
            }
        });
    });
}
function onSendGiftClick() {
    showPickUserPopup({
        titleLangKey: 'SendGiftTo',
        placeholder: 'Chat.Menu.SendGift',
        selfPresence: 'SendGiftSelfCaption',
        meAsSaved: false,
        onSelect: (chosen) => {
            PopupElement.createPopup(PopupSendGift, { peerId: chosen[0].peerId });
        },
        filterPeerTypeBy: ['isRegularUser', 'isBroadcast']
    });
}
function mountProfile() {
    const host = profileHost.value;
    if (!host)
        return;
    profileDispose = render(() => SolidJSHotReloadGuardProvider({
        get children() {
            return PeerProfile({
                peerId: rootScope.myId,
                isDialog: false,
                scrollable: props.tab.scrollable,
                setCollapsedOn: props.tab.container,
                onAvatarReady: (promise) => {
                    void promise.catch((error) => console.error('Failed to load settings profile avatar', error));
                }
            });
        }
    }), host);
}
function mountHeaderActions() {
    const qrButton = ButtonIcon('qr');
    const editButton = ButtonIcon('edit');
    const menuButton = ButtonMenuToggle({
        listenerSetter: props.tab.listenerSetter,
        direction: 'bottom-left',
        buttons: [{
                icon: 'logout',
                text: 'EditAccount.Logout',
                onClick: () => showLogOutPopup()
            }]
    });
    headerActionsHost = document.createElement('div');
    headerActionsHost.className = 'settings-header-actions-host';
    headerActionsHost.dataset.vueOwnedHost = 'settings-header-actions';
    headerActionsHost.style.display = 'contents';
    headerActionsHost.append(qrButton, editButton, menuButton);
    props.tab.header.append(headerActionsHost);
    attachClickEvent(qrButton, () => void showMyQrCodePopup(), { listenerSetter: props.tab.listenerSetter });
    attachClickEvent(editButton, props.tab.open.editProfile, { listenerSetter: props.tab.listenerSetter });
}
i18nAdapter.subscribe(() => {
    languageVersion.value += 1;
}, lifecycle);
subscribeToRootScopeEvent('premium_toggle', (value) => {
    premium.value = value;
}, lifecycle);
subscribeToRootScopeEvent('chat_automation_update', (bot) => {
    connectedBot.value = bot;
}, lifecycle);
subscribeToRootScopeEvent('stars_balance', () => {
    void loadStars();
}, lifecycle);
const isRTL = computed(() => {
    languageVersion.value;
    return i18nAdapter.getSnapshot().isRTL;
});
onMounted(() => {
    props.tab.container.classList.add('settings-container');
    mountHeaderActions();
    mountProfile();
    lottieLoader.loadLottieWorkers();
    void updateActiveSessions();
    void loadStars(true);
    void Promise.resolve(apiManagerProxy.isPremiumPurchaseBlocked()).then((blocked) => {
        if (!lifecycle.disposed)
            premiumBlocked.value = blocked;
    });
});
onBeforeUnmount(() => {
    contextMenuController.close();
    profileDispose === null || profileDispose === void 0 ? void 0 : profileDispose();
    profileDispose = undefined;
    props.tab.container.classList.remove('settings-container', 'profile-container');
    headerActionsHost === null || headerActionsHost === void 0 ? void 0 : headerActionsHost.remove();
    headerActionsHost = undefined;
    lifecycle.dispose();
});</script>

<template lang="pug">
div.settings-overview(data-testid="settings-overview" :dir="isRTL ? 'rtl' : 'ltr'")
  div.settings-profile-host(data-testid="settings-profile" ref="profileHost")

  .settings-search-shell
    span.tgico.settings-search-icon {{ getIconContent('search') }}
    input.settings-search-input(
      v-model="settingsSearchQuery"
      type="search"
      data-testid="settings-search"
      :aria-label="t('Search')"
      :placeholder="t('Search')"
    )

  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content.profile-buttons
          .row.row-with-icon.no-subtitle.row-clickable.hover-effect(
            data-testid="settings-row-active-sessions"
            role="button"
            tabindex="0"
            @click="onDevicesClick"
            @keydown="handleRowKeydown($event, onDevicesClick)"
          )
            .row-title-row.row-row
              .row-title {{ t('Devices') }}
              .row-title.row-title-right.row-title-right-secondary {{ activeSessionsCount }}
            span.row-icon.tgico.activesessions
          .row.row-with-icon.no-subtitle.row-clickable.hover-effect(
            v-for="row in filteredNavigationRows"
            :key="row.id"
            :data-testid="row.testId"
            role="button"
            tabindex="0"
            @click="openNavigation(row.id)"
            @keydown="handleRowKeydown($event, () => openNavigation(row.id))"
          )
            .row-title-row.row-row
              .row-title {{ t(row.label) }}
              .row-title.row-title-right.row-title-right-secondary(v-if="row.titleRight") {{ t(row.titleRight) }}
            span.row-icon.tgico(:class="row.icon")

  .sidebar-left-section-container(v-if="!premiumBlocked" data-testid="settings-premium-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .row.row-with-icon.no-subtitle.row-clickable.hover-effect(data-testid="settings-row-premium" role="button" tabindex="0" @click="PopupPremium.show()" @keydown="handleRowKeydown($event, () => PopupPremium.show())")
            .row-title-row.row-row
              .row-title {{ t('Premium.Boarding.Title') }}
            span.row-icon.tgico.star.row-icon-premium-color
          .row.row-with-icon.no-subtitle.row-clickable.hover-effect(v-if="starsBalance" data-testid="settings-row-stars" role="button" tabindex="0" @click="PopupElement.createPopup(PopupStars)" @keydown="handleRowKeydown($event, () => PopupElement.createPopup(PopupStars))")
            .row-title-row.row-row
              .row-title {{ t('MenuTelegramStars') }}
              .row-title.row-title-right.row-title-right-secondary {{ starsBalance }}
            span.row-icon.tgico.star.row-icon-stars-color
          .row.row-with-icon.no-subtitle.row-clickable.hover-effect(v-if="showTonStars" data-testid="settings-row-stars-ton" role="button" tabindex="0" @click="PopupElement.createPopup(PopupStars, {ton: true})" @keydown="handleRowKeydown($event, () => PopupElement.createPopup(PopupStars, {ton: true}))")
            .row-title-row.row-row
              .row-title {{ t('MenuTelegramStarsTon') }}
              .row-title.row-title-right.row-title-right-secondary {{ formatNanoton(tonBalance || '0') }}
            span.row-icon.tgico.ton
          .row.row-with-icon.no-subtitle.row-clickable.hover-effect(data-testid="settings-row-send-gift" role="button" tabindex="0" @click="onSendGiftClick" @keydown="handleRowKeydown($event, onSendGiftClick)")
            .row-title-row.row-row
              .row-title {{ t('Chat.Menu.SendGift') }}
            span.row-icon.tgico.gift
</template>
