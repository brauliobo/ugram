<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import contextMenuController from '@helpers/contextMenuController';
import {getMiddleware} from '@helpers/middleware';
import formatStarsAmount from '@appManagers/utils/payments/formatStarsAmount';
import {formatNanoton} from '@helpers/paymentsWrapCurrencyAmount';
import lottieLoader from '@lib/lottie/lottieLoader';
import apiManagerProxy from '@lib/apiManagerProxy';
import PopupElement from '@components/popups';
import PopupPremium from '@components/popups/premium';
import PopupSendGift from '@components/popups/sendGift';
import PopupStars from '@components/popups/stars';
import showPickUserPopup from '@components/popups/pickUser';
import rootScope from '@lib/rootScope';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, createManagerAccess, subscribeToRootScopeEvent} from '@/vue/adapters';
import {getActiveSessionsCount, SETTINGS_NAVIGATION_ROWS, shouldShowTonStars} from '@components/vueTabs/settingsModel';
import SettingsOverviewProfileHeader from '@components/vueTabs/SettingsOverviewProfileHeader.vue';
import {createSettingsOverviewProfileActions} from '@/vue/settings/settingsOverviewProfileActions';
import {createSettingsOverviewProfileController} from '@/vue/settings/settingsOverviewProfileController';
const props = defineProps({
    tab: {type: Object, required: true}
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
const activeSessionsCount = computed(() => authorizations.value ? getActiveSessionsCount(authorizations.value.length, connectedBot.value) : '');
const showTonStars = computed(() => shouldShowTonStars(hasTonTransactions.value, tonBalance.value));
const filteredNavigationRows = computed(() => {
    const query = settingsSearchQuery.value.trim().toLocaleLowerCase();
    if(!query)
        return SETTINGS_NAVIGATION_ROWS;
    return SETTINGS_NAVIGATION_ROWS.filter((row) => t(row.label).toLocaleLowerCase().includes(query));
});
let getAuthorizationsPromise;
const profileMiddleware = props.tab.middlewareHelper || getMiddleware();
const ownsProfileMiddleware = !props.tab.middlewareHelper;
const profileController = createSettingsOverviewProfileController({
    actions: createSettingsOverviewProfileActions({openEdit: props.tab.open.editProfile}),
    appSettings: createAppSettingsAdapter(),
    peerId: rootScope.myId
});
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function handleRowKeydown(event, action) {
    if(event.key !== 'Enter' && event.key !== ' ')
        return;
    event.preventDefault();
    action();
}
function openNavigation(target) {
    props.tab.open[target]();
}
function getAuthorizations(overwrite = false) {
    if(getAuthorizationsPromise && !overwrite)
        return getAuthorizationsPromise;
    const promise = getAuthorizationsPromise = accountManager.getAuthorizations();
    void promise.finally(() => {
        if(getAuthorizationsPromise === promise)
            getAuthorizationsPromise = undefined;
    });
    return promise;
}
async function updateActiveSessions(overwrite = false) {
    const botPromise = businessManager.getConnectedBot(overwrite).then((bot) => {
        connectedBot.value = bot;
        return bot;
    }, () => connectedBot.value);
    const [nextAuthorizations] = await Promise.all([
        getAuthorizations(overwrite),
        botPromise
    ]);
    if(lifecycle.disposed)
        return;
    authorizations.value = nextAuthorizations.authorizations;
}
async function loadStars(overwrite = false) {
    const [starsStatus, tonStatus] = await Promise.all([
        paymentsManager.getStarsStatus(overwrite),
        paymentsManager.getStarsStatusTon(overwrite)
    ]);
    if(lifecycle.disposed)
        return;
    starsBalance.value = Number(formatStarsAmount(starsStatus.balance));
    tonBalance.value = String(tonStatus.balance.amount);
    hasTonTransactions.value = hasTonTransactions.value || !!tonStatus.history?.length;
}
async function onDevicesClick() {
    if(!authorizations.value)
        await updateActiveSessions();
    try {
        connectedBot.value = await businessManager.getConnectedBot(true);
    }
    catch(_error) {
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
}
function onSendGiftClick() {
    showPickUserPopup({
        titleLangKey: 'SendGiftTo',
        placeholder: 'Chat.Menu.SendGift',
        selfPresence: 'SendGiftSelfCaption',
        meAsSaved: false,
        onSelect: (chosen) => {
            PopupElement.createPopup(PopupSendGift, {peerId: chosen[0].peerId});
        },
        filterPeerTypeBy: ['isRegularUser', 'isBroadcast']
    });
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
    lottieLoader.loadLottieWorkers();
    void updateActiveSessions();
    void loadStars(true);
    void Promise.resolve(apiManagerProxy.isPremiumPurchaseBlocked()).then((blocked) => {
        if(!lifecycle.disposed)
            premiumBlocked.value = blocked;
    });
});
onBeforeUnmount(() => {
    contextMenuController.close();
    props.tab.container.classList.remove('settings-container', 'profile-container');
    lifecycle.dispose();
    if(ownsProfileMiddleware) profileMiddleware.destroy();
});
</script>

<template lang="pug">
div.settings-overview(data-testid="settings-overview" :dir="isRTL ? 'rtl' : 'ltr'")
  SettingsOverviewProfileHeader(
    :controller="profileController"
    :language-version="languageVersion"
    :middleware="profileMiddleware"
    :t="t"
  )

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
